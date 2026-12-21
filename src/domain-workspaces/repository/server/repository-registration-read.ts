import { createHash } from "node:crypto";
import type { RepositoryContinuity } from "../../../workspace-continuity/workspace-continuity-types.ts";
import {readRepositoryContinuity} from "../../../workspace-continuity/server/workspace-continuity-wgcf-client.ts";
import {repositoryStatusNames} from "../../../workspace-registry/workspace-repository-status.ts";

function exact(value: unknown, keys: string[]): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).sort().join(",") === [...keys].sort().join(",");
}

export async function readCommittedRepositoryStatus(names: string[], options: Parameters<typeof readRepositoryContinuity>[1] = {}): Promise<RepositoryContinuity> {
  const byKey = new Map(repositoryStatusNames(names).map(name =>
    [createHash("sha256").update("repo:" + name).digest("hex"), name]));
  const keys = [...byKey.keys()].sort();
  const body = await readRepositoryContinuity(keys, options);
  const invalid = () => new Error("Repository registration could not be verified. Refresh the register.");
  if (!exact(body, ["schema_version", "artifact_type", "projection_state", "authority_revision", "selection", "records", "projection_digest"]) ||
      body.schema_version !== 1 || body.artifact_type !== "workspace-repository-statuses" || body.projection_state !== "current" ||
      typeof body.authority_revision !== "string" || !/^[a-f0-9]{40}$/.test(body.authority_revision) ||
      JSON.stringify(body.selection) !== JSON.stringify(keys) || !Array.isArray(body.records) ||
      body.records.length !== keys.length || keys.length !== names.length) throw invalid();
  const inventory: RepositoryContinuity["inventory"][number][] = [];
  const intake: RepositoryContinuity["intake"][number][] = [];
  for (const [i, row] of body.records.entries()) {
    if (row?.key !== keys[i]) throw invalid();
    const name = byKey.get(keys[i])!;
    if (row.phase === "absent" && exact(row, ["key","phase"])) continue;
    const {version,status} = row;
    if (!Number.isSafeInteger(row.version) || row.version < 1) throw invalid();
    const fields = ["key","phase","version","status"];
    if (row.phase === "intake" && ["proposed","admitted","out-of-scope"].includes(row.status) && exact(row,fields)) {
      intake.push({kind:"repo", name, status});
    } else if (row.phase === "inventory" && ["active","suspended","retired"].includes(row.status) &&
        typeof row.lifecycle === "string" && row.lifecycle.trim() && exact(row,[...fields,"lifecycle"])) {
      inventory.push({kind:"repo",record_id:"repo:" + name,record_version:version,posture:status,lifecycle:row.lifecycle});
    } else throw invalid();
  }
  return {authority:{revision:body.authority_revision}, inventory, intake};
}
