import { repositoryWorkspaceName } from "../domain/repository-workspace-reference.ts";
import type { RepositoryWorkspaceRecord } from "../domain/repository-types.ts";
import type { RepositoryCustodyWorkflowResult, RepositoryRegisterRow } from "./repository-custody-live-types.ts";

// A pointer for opening the original only. Registry and Lifecycle read it
// independently before enabling a decision.
function verifiedRequestId(result: RepositoryCustodyWorkflowResult) {
  const provider = result.provider_readback;
  const identity = result.receipt?.repository_identity;
  return result.status === "succeeded" && result.receipt?.outcome === "succeeded" &&
    provider?.provider_lifecycle_state === "active" && identity?.provider === provider.repository_identity.provider &&
    identity?.provider_repository_id === provider.repository_identity.provider_repository_id &&
    repositoryWorkspaceName(result.request.requested_custody.workspace_owner_ref)
      ? result.request.request_id : undefined;
}

export function projectRepositoryProvisioningResults(
  records: readonly RepositoryWorkspaceRecord[],
  resultsByRequestId: Readonly<
    Record<string, RepositoryCustodyWorkflowResult>
  >,
): RepositoryWorkspaceRecord[] {
  const projected = [...records];
  const providerIds = new Set(
    records
      .map((record) => record.providerIdentity?.repositoryId)
      .filter((value): value is string => Boolean(value)),
  );

  for (const result of Object.values(resultsByRequestId)) {
    if (
      result.status !== "succeeded" ||
      result.request.action !== "provision-new" ||
      result.receipt?.custody.after !== "provisioned" ||
      !result.provider_readback ||
      !result.receipt.repository_identity
    ) {
      continue;
    }
    const providerId = result.provider_readback.repository_identity.provider_repository_id;
    if (providerIds.has(providerId)) continue;
    providerIds.add(providerId);
    projected.push(repositoryRecordFromCustodyResult(result));
  }
  return projected;
}

export function repositoryProvisionedRecordId(
  result: RepositoryCustodyWorkflowResult,
) {
  const providerId = result.provider_readback?.repository_identity.provider_repository_id;
  return providerId ? `repo-provider-${providerId}` : null;
}

export function projectRepositoryCustodyResults(
  records: readonly RepositoryWorkspaceRecord[],
  resultsByRepositoryId: Readonly<
    Record<string, RepositoryCustodyWorkflowResult>
  >,
): RepositoryWorkspaceRecord[] {
  const projected = records.map((record) => {
    const result = resultsByRepositoryId[record.id];
    if (
      result?.status !== "succeeded" ||
      !record.custody ||
      !record.providerIdentity ||
      result.request.target.provider !== record.providerIdentity.provider ||
      result.request.target.provider_repository_id !==
        record.providerIdentity.repositoryId ||
      result.request.requested_custody.workspace_owner_ref !==
        record.custody.workspaceOwnerRef ||
      result.receipt?.custody.after !== "linked"
    ) {
      return record;
    }
    return {
      ...record,
      setupRecord: setupRecord(result),
      custody: {
        ...record.custody,
        state: "linked" as const,
        verifiedRequestId: verifiedRequestId(result),
      },
      nextAction:
        "Review the authoritative custody receipt and use separate downstream actions when required.",
    };
  });
  const providerIds = new Set(projected.map((record) => record.providerIdentity?.repositoryId));
  for (const result of Object.values(resultsByRepositoryId)) {
    const providerId = result.provider_readback?.repository_identity.provider_repository_id;
    if (
      result.status === "succeeded" && result.request.action === "link-existing" &&
      result.receipt?.custody.after === "linked" && providerId && !providerIds.has(providerId)
    ) {
      providerIds.add(providerId);
      projected.push(repositoryRecordFromCustodyResult(result));
    }
  }
  return projected;
}

// Capture the original, validated setup separately from later Registry and GitHub reads.
function setupRecord(result: RepositoryCustodyWorkflowResult): RepositoryWorkspaceRecord["setupRecord"] {
  const { request, provider_readback: readback, receipt } = result;
  const identity = receipt?.repository_identity;
  if (!readback || !receipt || !identity || receipt.outcome !== "succeeded" ||
      receipt.action !== request.action || readback.action !== request.action ||
      identity.provider_repository_id !== readback.repository_identity.provider_repository_id ||
      readback.provider_lifecycle_state !== "active" ||
      (request.action === "link-existing"
        ? identity.provider_repository_id !== request.target.provider_repository_id
        : readback.applied_provisioning?.initialization_state !== "initialized")) return undefined;
  return {
    action: request.action,
    completedAt: receipt.completed_at,
    fullName: readback.canonical_owner + "/" + readback.canonical_name,
    repositoryId: identity.provider_repository_id,
    visibility: readback.visibility,
    receiptId: receipt.receipt_id,
    requestId: request.request_id,
  };
}

function repositoryRecordFromCustodyResult(
  result: RepositoryCustodyWorkflowResult,
): RepositoryWorkspaceRecord {
  if (
    !result.provider_readback ||
    !result.receipt
  ) {
    throw new Error("Repository provisioning result is not projectable.");
  }
  return projectRepositoryRegisterRow(repositoryRegisterFacts(result), {
    setup: setupRecord(result), verified: verifiedRequestId(result),
  });
}

// The original receipt and the service's verified list share one presentation.
export function repositoryRegisterFacts(result: RepositoryCustodyWorkflowResult): RepositoryRegisterRow {
  const {request, provider_readback: provider, receipt} = result;
  if (!provider || !receipt || result.status !== "succeeded") {
    throw new Error("A verified repository result is required.");
  }
  return {
    action: request.action, request_id: request.request_id,
    workspace_owner_ref: request.requested_custody.workspace_owner_ref,
    custody_kind: request.requested_custody.custody_kind,
    description: request.action === "provision-new" ? request.provisioning.description : null,
    provider_repository_id: provider.repository_identity.provider_repository_id,
    owner: provider.canonical_owner, name: provider.canonical_name, url: provider.canonical_url,
    visibility: provider.visibility, observed_at: provider.observed_at,
    completed_at: receipt.completed_at, receipt_id: receipt.receipt_id,
    workspace_intake: receipt.downstream_handoffs.workspace_intake,
    active_inventory: receipt.downstream_handoffs.active_inventory,
  };
}

export function projectRepositoryRegisterRow(
  row: RepositoryRegisterRow,
  original?: { setup: RepositoryWorkspaceRecord["setupRecord"]; verified: string | undefined },
): RepositoryWorkspaceRecord {
  const providerId = row.provider_repository_id;
  const provisioned = row.action === "provision-new";
  const description = provisioned
    ? row.description ?? "Governed repository source."
    : "Existing GitHub repository linked to the workspace.";
  const requestId = repositoryWorkspaceName(row.workspace_owner_ref) ? row.request_id : undefined;
  return {
    visibility: row.visibility,
    visibilityObservedAt: row.observed_at,
    setupRecord: original ? original.setup : {
      action: row.action, completedAt: row.completed_at, fullName: row.owner + "/" + row.name,
      repositoryId: providerId, visibility: row.visibility, receiptId: row.receipt_id, requestId: row.request_id,
    },
    admissionPosture: [
      {
        description: "Provisioning does not admit the repository to workspace inventory.",
        id: "admission",
        items: [
          {
            detail: "The custody receipt makes a separate intake request available.",
            label: "Workspace intake",
            state: "ready",
            tone: "warn",
            value: row.workspace_intake,
          },
          {
            detail: "Active inventory remains a separate governed action.",
            label: "Active inventory",
            state: "pending",
            tone: "warn",
            value: row.active_inventory,
          },
        ],
        kicker: "Admission",
        title: "Workspace Admission",
        tone: "warn",
      },
    ],
    admissionState: "ready",
    blockers: [],
    boundary: description,
    custody: {
      kind: row.custody_kind,
      state: provisioned ? "provisioned" : "linked",
      verifiedRequestId: original ? original.verified : requestId,
      workspaceOwnerRef: row.workspace_owner_ref,
    },
    githubUrl: row.url,
    id: `repo-provider-${providerId}`,
    lastValidation: `provider readback / ${row.observed_at}`,
    lifecycle: provisioned ? "provisioned" : "linked",
    name: row.name,
    nextAction:
      "Start onboarding in Workspace Registry to use this repository for managed work.",
    owner: row.workspace_owner_ref,
    purpose: description,
    providerIdentity: {
      host: "github.com",
      name: row.name,
      owner: row.owner,
      provider: "github",
      repositoryId: providerId,
    },
    repoClass: "owner-repository",
    role: "source-custody",
    routeSource: provisioned ? "Repository creation receipt" : "Repository link receipt",
    runtimeLane: {
      decision: "pending",
      detail: "Runtime selection remains part of repository admission.",
      status: "decision-needed",
      tone: "warn",
    },
    securityBinding: {
      detail: "Security triggers are evaluated during repository admission.",
      required: false,
      status: "review-trigger-check-needed",
      subject: false,
      tone: "warn",
    },
    tone: "warn",
  };
}
export function repositoryCustodyHistoryForRecord(
  repository: RepositoryWorkspaceRecord | null,
  results: readonly RepositoryCustodyWorkflowResult[],
): RepositoryCustodyWorkflowResult[] {
  const identity = repository?.providerIdentity;
  if (!identity) return [];
  const matching = results.filter(result => result.receipt_ref && result.receipt &&
    result.receipt.repository_identity?.provider === identity.provider &&
    result.receipt.repository_identity.provider_repository_id === identity.repositoryId &&
    result.provider_readback?.repository_identity.provider === identity.provider &&
    result.provider_readback.repository_identity.provider_repository_id === identity.repositoryId);
  return [...new Map(matching.map(result => [result.receipt_ref!.digest, result])).values()]
    .sort((a,b) => a.receipt!.completed_at.localeCompare(b.receipt!.completed_at));
}
