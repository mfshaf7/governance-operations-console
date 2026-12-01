"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { browserOperationTabStorage } from "../../operation-runtime/browser-draft-store.ts";
import { prototypeOwnerProgressIsNewer } from "./prototype-workspace-live-projection.ts";

import type {
  PrototypeRecord,
} from "../read-model/prototype-workspace-read-model.ts";
import type { PrototypeLandingDraft } from "../work-model/workflows/landing/prototype-landing-model.ts";
import { prototypeLandingSourceHomeMatches, prototypeLandingSourcePosture } from "../work-model/workflows/landing/prototype-landing-source-model.ts";
import {
  assertPrototypeLandingPreparation,
  assertPrototypeLandingResult,
  prototypeLandingIngress,
} from "./prototype-landing-live-contract.ts";
import type {
  PrototypeLandingCanonicalSupportProfile,
  PrototypeLandingLiveApiError,
  PrototypeLandingLiveProjection,
  PrototypeLandingLiveRunResult,
  PrototypeLandingPreparation,
  PrototypeLandingRunInput,
  PrototypeLandingSourceIntent,
  PrototypeLandingSubmissionIntent,
} from "./prototype-landing-live-types.ts";

const missingConfigurationCode = "prototype_landing_live_mode_required";

type RequestIdentity = Readonly<{
  acceptedAt: string;
  requestId: string;
}>;

function retainedLandingIdentity(key: string): (RequestIdentity & { draftFingerprint: string }) | undefined {
  try {
    const data = JSON.parse(browserOperationTabStorage()?.getItem(key) ?? "null");
    if (/^[a-f0-9]{64}$/.test(data?.draftFingerprint ?? "") &&
        /^prototype-landing-request:[a-z0-9._:-]{3,200}$/.test(data?.requestId ?? "") &&
        Number.isFinite(Date.parse(data.acceptedAt ?? ""))) {
      return { requestId: data.requestId, acceptedAt: data.acceptedAt, draftFingerprint: data.draftFingerprint };
    }
  } catch { /* The current tab can still use the retained owner projection. */ }
}

export class PrototypeLandingClientError extends Error {
  readonly code: string;
  readonly retryable: boolean;
  readonly status: number;

  constructor(value: PrototypeLandingLiveApiError, status = 0) {
    super(value.error);
    this.code = value.code;
    this.retryable = value.retryable;
    this.status = status;
  }
}

export function prototypeLandingAllowsLocalFallback(error: unknown) {
  return (
    error instanceof PrototypeLandingClientError &&
    error.code === missingConfigurationCode
  );
}

const emptySourceProjections: Readonly<Record<string, PrototypeLandingLiveProjection>> = {};

export function usePrototypeLandingLiveRuntime(sourceProjections = emptySourceProjections) {
  const [projectionsByRecordId, setProjectionsByRecordId] = useState<
    Readonly<Record<string, PrototypeLandingLiveProjection>>
  >({});
  const identities = useRef(new Map<string, RequestIdentity>());
  const sequence = useRef(0);
  useEffect(() => {
    setProjectionsByRecordId((current) => {
      let next = current;
      for (const [id, projection] of Object.entries(sourceProjections)) {
        if (prototypeOwnerProgressIsNewer(projection.result, current[id]?.result)) next = { ...next, [id]: projection };
      }
      return next;
    });
  }, [sourceProjections]);

  const retain = useCallback(
    (
      input: PrototypeLandingRunInput,
      result: ReturnType<typeof assertPrototypeLandingResult>,
    ): PrototypeLandingLiveRunResult => {
      setProjectionsByRecordId((current) => !prototypeOwnerProgressIsNewer(result, current[input.record.id]?.result) ? current : ({
        ...current,
        [input.record.id]: {
          draft: input.draft,
          draftKey: input.draftKey,
          recordId: input.record.id,
          result,
        },
      }));
      return { draftKey: input.draftKey, mode: "live", result };
    },
    [],
  );

  const run = useCallback(
    async (input: PrototypeLandingRunInput) => {
      const current = projectionsByRecordId[input.record.id];
      const identityKey = `${input.record.id}\n${input.draftKey}`;
      const storageKey = `console:prototype-landing-original:${input.record.id}`;
      if (current && !terminal(current.result.status) && current.draftKey !== input.draftKey) throw new Error("The current Landing request is immutable. Continue it or cancel before changing setup input.");
      if (current && current.draftKey === input.draftKey) {
        if (["cancelled", "rejected", "requires-action"].includes(current.result.status)) {
          identities.current.delete(identityKey);
          try { browserOperationTabStorage()?.removeItem(storageKey); } catch { /* A confirmed owner disposition permits another review. */ }
        }
        else if (terminal(current.result.status)) {
          return retain(input, current.result);
        } else return retain(
          input,
          await commandRequest(current.result.request_id, "continue"),
        );
      }

      const fingerprintBytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input.draftKey));
      const draftFingerprint = Array.from(new Uint8Array(fingerprintBytes), byte => byte.toString(16).padStart(2, "0")).join("");
      const retained = retainedLandingIdentity(storageKey);
      if (retained && retained.draftFingerprint !== draftFingerprint) {
        throw new Error("The original Landing request has different setup details. Review its saved outcome before changing the setup.");
      }
      let identity = identities.current.get(identityKey) ?? retained;
      if (identity) {
        try {
          const original = await readRequest(identity.requestId);
          return retain(input, original);
        } catch (failure) {
          if (!(failure instanceof PrototypeLandingClientError) || failure.status !== 404) throw failure;
        }
      }
      if (!identity) {
        sequence.current += 1;
        const acceptedAt = new Date().toISOString();
        identity = {
          acceptedAt,
          requestId: `prototype-landing-request:${prototypeSlug(input.record)}:${Date.now()}${sequence.current}`,
        };
        identities.current.set(identityKey, identity);
        try { browserOperationTabStorage()?.setItem(storageKey, JSON.stringify({ ...identity, draftFingerprint })); }
        catch { /* The exact original remains in this tab until the owner records it. */ }
      }
      const prototypeId = `prototype:${prototypeSlug(input.record)}`;
      const preparation = await prepare(prototypeId);
      const result = await submit(
        prototypeLandingSubmissionIntent(input, identity, preparation),
      );
      retain(input, result);
      if (terminal(result.status)) return retain(input, result);
      return retain(input, await commandRequest(result.request_id, "continue"));
    },
    [projectionsByRecordId, retain],
  );

  const read = useCallback(
    async (input: PrototypeLandingRunInput, requestId: string) =>
      retain(input, await readRequest(requestId)),
    [retain],
  );

  const cancel = useCallback(
    async (input: PrototypeLandingRunInput, requestId: string) =>
      retain(input, await commandRequest(requestId, "cancel")),
    [retain],
  );

  return { cancel, projectionsByRecordId, read, run };
}

export function prototypeLandingSubmissionIntent(
  input: PrototypeLandingRunInput,
  identity: RequestIdentity,
  preparation: PrototypeLandingPreparation,
): PrototypeLandingSubmissionIntent {
  const source = prototypeLandingSourceIntent(input.record);
  if (!prototypeLandingSourceHomeMatches(input.draft.sourceHome, source.posture)) {
    throw new Error("The Landing source home differs from the current source authority. Reload the record before reviewing Landing again.");
  }
  const prototypeId = `prototype:${prototypeSlug(input.record)}`;
  const ingress = prototypeLandingIngress(input.record.ingress);
  return {
    accepted_at: identity.acceptedAt,
    draft: input.draft,
    ingress_class: ingress,
    prototype_id: prototypeId,
    request_id: identity.requestId,
    reviewed_preparation: preparation,
    source,
    suggestions: {
      name: input.record.name || null,
      objective: input.record.summary || null,
      support_profile: supportProfile(input.record.landing.supportProfile),
    },
  };
}

export function prototypeLandingSourceIntent(
  record: PrototypeRecord,
): PrototypeLandingSourceIntent {
  const evidence = record.sourceEvidence;
  const posture = evidence?.posture ?? prototypeLandingSourcePosture(record.landing.sourceHome);
  const intent = {
    authority: evidence?.authority ?? ingressAuthority(record),
    imported_content_digest: evidence?.importedContentDigest ?? null,
    origin_digest: evidence?.originDigest ?? null,
    posture,
    ref: record.sourceRef,
    revision: evidence?.revision ?? exactRevision(record),
  } satisfies PrototypeLandingSourceIntent;

  if (posture === "import-to-studio") {
    if (
      !intent.ref.startsWith("import://staged/") ||
      !intent.origin_digest ||
      !intent.imported_content_digest
    ) {
      throw new Error(
        "Imported Landing requires a staged import ref and both source digests.",
      );
    }
  } else if (
    posture !== "create-studio-source" &&
    !intent.revision
  ) {
    throw new Error(
      "Existing-source Landing requires an immutable source revision.",
    );
  }
  return intent;
}

function ingressAuthority(record: PrototypeRecord) {
  switch (record.ingress) {
    case "local-entry":
      return "operator";
    case "proposal-routed":
      return "workspace-proposals";
    case "existing-source":
      return "source-owner";
    case "imported":
      return "import-provider";
  }
}

function exactRevision(record: PrototypeRecord) {
  return [record.projectionVersion, record.sourceRef, record.sourcePath]
    .map((value) => value.match(/(?:^|[^0-9a-f])([0-9a-f]{40})(?:$|[^0-9a-f])/i)?.[1])
    .find(Boolean) ?? null;
}

function supportProfile(value: string): PrototypeLandingCanonicalSupportProfile {
  const mapped = {
    "custom-support": "custom",
    "interactive-prototype": "interactive",
    "simple-prototype": "simple",
  }[value] ?? value;
  return mapped as PrototypeLandingCanonicalSupportProfile;
}

function prototypeSlug(record: PrototypeRecord) {
  const slug = record.id
    .replace(/^prototype[:-]/, "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!slug) throw new Error("Prototype Landing requires a stable Prototype id.");
  return slug;
}

function terminal(status: string) {
  return new Set(["cancelled", "rejected", "requires-action", "succeeded"]).has(
    status,
  );
}

async function prepare(prototypeId: string) {
  return assertPrototypeLandingPreparation(
    await api("/api/prototypes/landings/preparations", {
      body: JSON.stringify({ prototype_id: prototypeId }),
      method: "POST",
    }),
  );
}

async function submit(intent: PrototypeLandingSubmissionIntent) {
  return recoverLandingMutation(intent.request_id, async () => assertPrototypeLandingResult(
    await api("/api/prototypes/landings/requests", {
      body: JSON.stringify(intent),
      method: "POST",
    }),
    intent.request_id,
  ));
}

async function readRequest(requestId: string) {
  return assertPrototypeLandingResult(
    await api(
      `/api/prototypes/landings/requests/${encodeURIComponent(requestId)}`,
      { cache: "no-store" },
    ),
    requestId,
  );
}

async function commandRequest(requestId: string, action: "cancel" | "continue") {
  return recoverLandingMutation(requestId, async () => assertPrototypeLandingResult(
    await api(
      `/api/prototypes/landings/requests/${encodeURIComponent(requestId)}/${action}`,
      { body: "{}", method: "POST" },
    ),
    requestId,
  ), action === "cancel");
}

async function recoverLandingMutation(
  requestId: string,
  mutate: () => ReturnType<typeof readRequest>,
  cancelling = false,
) {
  try {
    return await mutate();
  } catch (failure) {
    if (failure instanceof PrototypeLandingClientError &&
        failure.status >= 400 && failure.status < 500 &&
        ![408, 409, 429].includes(failure.status)) throw failure;
    const original = await readRequest(requestId).catch(() => null);
    if (original && (!cancelling || ["cancelled", "cancelling", "succeeded"].includes(original.status))) return original;
    throw failure;
  }
}

async function api(path: string, init: RequestInit) {
  const response = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json" },
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw clientError(body, response.status);
  return body;
}

function clientError(value: unknown, status: number) {
  if (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    typeof (value as Record<string, unknown>).code === "string" &&
    typeof (value as Record<string, unknown>).error === "string" &&
    typeof (value as Record<string, unknown>).retryable === "boolean"
  ) {
    return new PrototypeLandingClientError(
      value as PrototypeLandingLiveApiError, status,
    );
  }
  return new PrototypeLandingClientError({
    code: "prototype_landing_adapter_failed",
    error: "Prototype Landing adapter failed.",
    retryable: false,
  }, status);
}
