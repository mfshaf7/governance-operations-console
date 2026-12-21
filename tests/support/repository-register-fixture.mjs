import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { projectRepositoryProvisioningResults, projectRepositoryCustodyResults, repositoryProvisionedRecordId } =
  require("../../src/domain-workspaces/repository/live-runtime/repository-custody-live-projection.ts");
const { projectRepositoryCurrentInventory } =
  require("../../src/domain-workspaces/repository/live-runtime/repository-inventory-live-projection.ts");
const { repositoryMatchesSelection, repositoryRegisterStatuses } =
  require("../../src/domain-workspaces/repository/read-model/repository-register-selection.ts");

export function mockRepositoryRegister(page, fixture, {
  empty = false, inventoryAvailable = true, internalRegistration = null,
} = {}) {
  return page.route("**/api/repositories/register?*", route => {
    const request = route.request();
    if (request.method() !== "GET") return route.fallback();
    if (internalRegistration === "unavailable") {
      return route.fulfill({ status: 503, json: { error: "Synthetic register source unavailable" } });
    }
    const q = new URL(request.url()).searchParams;
    const selection = {
      query: (q.get("q") ?? "").toLowerCase(), status: q.get("status") ?? "all", account: q.get("account") ?? "all",
    };
    const result = fixture.result;
    const provisioned = projectRepositoryProvisioningResults([], empty ? {} : { [result.request.request_id]: result });
    const projected = projectRepositoryCustodyResults(provisioned, empty ? {} : { [repositoryProvisionedRecordId(result)]: result });
    const registrations = internalRegistration ? {
      mode: "current", instanceId: "synthetic-installation",
      recordIds: projected.map(row => row.custody.workspaceOwnerRef),
      records: [{
        record_id: "repo:synthetic-source", version: 7, record_digest: "sha256:" + "a".repeat(64),
        phase: ["proposed", "admitted"].includes(internalRegistration) ? "intake" : "inventory",
        status: internalRegistration,
        provider_repository: {
          provider: "github",
          provider_repository_id: result.provider_readback.repository_identity.provider_repository_id,
          full_name: result.provider_readback.canonical_owner + "/" + result.provider_readback.canonical_name,
        },
      }],
    } : { mode: "not-configured" };
    const inventory = projectRepositoryCurrentInventory(projected, inventoryAvailable ? fixture.continuity : null, registrations);
    const records = inventory.filter(row => repositoryMatchesSelection(row, selection));
    const all = inventory.filter(row => repositoryMatchesSelection(row, {...selection,status:"all"}));
    const summary = Object.fromEntries(repositoryRegisterStatuses.map(status=>[status,all.filter(row=>row.admissionState===status).length]));
    if (q.get("view") === "summary") {
      const counts = Object.fromEntries(repositoryRegisterStatuses.map(status => [status, 0]));
      for (const row of records) counts[row.admissionState]++;
      return route.fulfill({ json: { counts, next_cursor: null } });
    }
    return route.fulfill({ json: {
      mode: "live", status: "current", error: null, records, page: { selection, next_cursor: null, total: null, counts: summary, count_cursor: null },
    } });
  });
}
