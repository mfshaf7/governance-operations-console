"use client";

import { useCallback, useRef, useState } from "react";

import {
  assertRepositoryLifecycleLiveSnapshot,
  assertRepositoryLifecycleWorkflowResult,
  isRepositoryLifecycleLiveApiError,
} from "./repository-lifecycle-live-contract.ts";
import type {
  RepositoryLifecycleCommandIntent,
  RepositoryLifecycleLiveSnapshot,
  RepositoryLifecycleWorkflowResult,
} from "./repository-lifecycle-live-types.ts";

export class RepositoryLifecycleClientError extends Error {
  readonly code: string;
  readonly retryable: boolean;

  constructor(message: string, code: string, retryable = false) {
    super(message);
    this.code = code;
    this.retryable = retryable;
  }
}

export function useRepositoryLifecycleLiveRuntime() {
  const readVersions = useRef(new Map<string, number>());
  const [refreshingRepositoryIds, setRefreshingRepositoryIds] = useState<ReadonlySet<string>>(new Set());
  const [snapshotsByRepositoryId, setSnapshotsByRepositoryId] = useState<
    Readonly<Record<string, RepositoryLifecycleLiveSnapshot>>
  >({});
  const [resultsByRepositoryId, setResultsByRepositoryId] = useState<
    Readonly<Record<string, RepositoryLifecycleWorkflowResult>>
  >({});
  const [errorsByRepositoryId, setErrorsByRepositoryId] = useState<
    Readonly<Record<string, RepositoryLifecycleClientError>>
  >({});
  const [pendingRepositoryId, setPendingRepositoryId] = useState<string | null>(
    null,
  );
  const [originalRequests, setOriginalRequests] = useState<Readonly<Record<string, RepositoryLifecycleCommandIntent>>>({});
  const [checkedRequests, setCheckedRequests] = useState<ReadonlySet<string>>(new Set());

  const refresh = useCallback(
    async ({
      provider,
      providerRepositoryId,
      repositoryId,
    }: {
      provider: string;
      providerRepositoryId: string;
      repositoryId: string;
    }) => {
      const version = (readVersions.current.get(repositoryId) ?? 0) + 1;
      readVersions.current.set(repositoryId, version);
      setRefreshingRepositoryIds(current => new Set([...current, repositoryId]));
      setErrorsByRepositoryId((current) => withoutKey(current, repositoryId));
      try {
        const response = await fetch(
          lifecycleRepositoryPath(provider, providerRepositoryId),
          { cache: "no-store", signal: AbortSignal.timeout(15_000) },
        );
        const body: unknown = await response.json().catch(() => null);
        if (!response.ok) throw clientError(body);
        const snapshot = assertRepositoryLifecycleLiveSnapshot(body);
        if (snapshot.audit && (snapshot.audit.repository_identity.provider !== provider ||
            snapshot.audit.repository_identity.provider_repository_id !== providerRepositoryId)) {
          throw new RepositoryLifecycleClientError("The status belongs to a different repository.", "repository_lifecycle_identity_mismatch");
        }
        if (readVersions.current.get(repositoryId) !== version) return snapshot;
        setSnapshotsByRepositoryId((current) => ({
          ...current,
          [repositoryId]: snapshot,
        }));
        return snapshot;
      } catch (error) {
        const failure = normalizeClientError(error);
        if (readVersions.current.get(repositoryId) !== version) throw failure;
        setErrorsByRepositoryId((current) => ({
          ...current,
          [repositoryId]: failure,
        }));
        throw failure;
      } finally {
        if (readVersions.current.get(repositoryId) === version) setRefreshingRepositoryIds(current => { const next = new Set(current); next.delete(repositoryId); return next; });
      }
    },
    [],
  );

  const execute = useCallback(async (intent: RepositoryLifecycleCommandIntent) => {
    setOriginalRequests(current => ({ ...current, [intent.repositoryId]: intent }));
    setCheckedRequests(current => {
      const next = new Set(current);
      next.delete(intent.repositoryId);
      return next;
    });
    setPendingRepositoryId(intent.repositoryId);
    setResultsByRepositoryId(current => withoutKey(current, intent.repositoryId));
    setErrorsByRepositoryId((current) => withoutKey(current, intent.repositoryId));
    try {
      const response = await fetch("/api/repositories/lifecycle/requests", {
        body: JSON.stringify(intent),
        signal: AbortSignal.timeout(30_000),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        // A refused first submission has no original action to recover. Keep
        // the request for ambiguous responses and for every interrupted retry.
        if (!intent.retryOriginal && isRepositoryLifecycleLiveApiError(body) &&
            [400, 403, 409].includes(response.status) && !body.retryable) {
          setOriginalRequests(current => withoutKey(current, intent.repositoryId));
        }
        throw clientError(body);
      }
      const result = assertRepositoryLifecycleWorkflowResult(body);
      assertOriginalLifecycleResult(result, intent);
      setResultsByRepositoryId((current) => ({
        ...current,
        [intent.repositoryId]: result,
      }));
      if (result.audit) {
        setSnapshotsByRepositoryId((current) => ({
          ...current,
          [intent.repositoryId]: {
            audit: result.audit,
            error: null,
            mode: "live",
            observedAt: new Date().toISOString(),
            status: "current",
          },
        }));
      }
      if (result.status !== "applying" && !result.retryable) {
        setOriginalRequests(current => withoutKey(current, intent.repositoryId));
      }
      return result;
    } catch (error) {
      const failure = normalizeClientError(error);
      setErrorsByRepositoryId((current) => ({
        ...current,
        [intent.repositoryId]: failure,
      }));
      throw failure;
    } finally {
      setPendingRepositoryId(null);
    }
  }, []);

  const read = useCallback(
    async (intent: RepositoryLifecycleCommandIntent) => {
      const { repositoryId, requestId } = intent;
      setPendingRepositoryId(repositoryId);
      setErrorsByRepositoryId((current) => withoutKey(current, repositoryId));
      setCheckedRequests(current => {
        const next = new Set(current);
        next.delete(repositoryId);
        return next;
      });
      try {
        const response = await fetch(
          `/api/repositories/lifecycle/requests/${encodeURIComponent(requestId)}`,
          { cache: "no-store", signal: AbortSignal.timeout(15_000) },
        );
        const body: unknown = await response.json().catch(() => null);
        if (!response.ok) throw clientError(body);
        const result = assertRepositoryLifecycleWorkflowResult(body);
        assertOriginalLifecycleResult(result, intent);
        setResultsByRepositoryId((current) => ({
          ...current,
          [repositoryId]: result,
        }));
        if (result.audit) setSnapshotsByRepositoryId(current => ({ ...current, [repositoryId]: {
          audit: result.audit, error: null, mode: "live", observedAt: new Date().toISOString(), status: "current",
        } }));
        if (result.status !== "applying" && !result.retryable) {
          setOriginalRequests(current => withoutKey(current, repositoryId));
        }
        setCheckedRequests(current => new Set(current).add(repositoryId));
        return result;
      } catch (error) {
        const failure = normalizeClientError(error);
        setErrorsByRepositoryId((current) => ({
          ...current,
          [repositoryId]: failure,
        }));
        throw failure;
      } finally {
        setPendingRepositoryId(null);
      }
    },
    [],
  );

  return {
    refreshingRepositoryIds,
    errorsByRepositoryId,
    execute,
    originalRequests,
    checkedRequests,
    pendingRepositoryId,
    read,
    refresh,
    resultsByRepositoryId,
    snapshotsByRepositoryId,
  };
}

function assertOriginalLifecycleResult(result: RepositoryLifecycleWorkflowResult, intent: RepositoryLifecycleCommandIntent) {
  const identity = result.request.repository_identity;
  if (result.request.request_id !== intent.requestId || result.request.action !== intent.action ||
      identity.provider !== intent.provider || identity.provider_repository_id !== intent.providerRepositoryId ||
      result.request.requested_at !== intent.requestedAt ||
      result.request.authority.provider_credential_binding_ref?.digest !== intent.review.binding_digest ||
      result.request.impact.impact_assessment_ref.digest !== intent.review.impact_assessment_ref.digest ||
      result.request.current_state.provider_version !== intent.review.provider_version ||
      result.audit && (result.audit.repository_identity.provider !== identity.provider ||
        result.audit.repository_identity.provider_repository_id !== identity.provider_repository_id)) {
    throw new RepositoryLifecycleClientError("The response could not be verified against the original repository action.", "repository_lifecycle_identity_mismatch");
  }
}

function lifecycleRepositoryPath(
  provider: string,
  providerRepositoryId: string,
) {
  return `/api/repositories/lifecycle/repositories/${encodeURIComponent(provider)}/${encodeURIComponent(providerRepositoryId)}`;
}

function clientError(value: unknown) {
  return isRepositoryLifecycleLiveApiError(value)
    ? new RepositoryLifecycleClientError(
        value.error,
        value.code,
        value.retryable,
      )
    : new RepositoryLifecycleClientError(
        "Repository lifecycle request failed.",
        "repository_lifecycle_request_failed",
      );
}

function normalizeClientError(error: unknown) {
  return error instanceof RepositoryLifecycleClientError
    ? error
    : new RepositoryLifecycleClientError(
        error instanceof Error
          ? error.message
          : "Repository lifecycle request failed.",
        "repository_lifecycle_projection_invalid",
      );
}

function withoutKey<T>(source: Readonly<Record<string, T>>, key: string) {
  const next = { ...source };
  delete next[key];
  return next;
}
