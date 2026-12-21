import {createHash} from "node:crypto";
import type {RepositoryWorkspaceRecord} from "../domain/repository-types.ts";
import {assertRepositoryRegistrationLookup} from "../../../workspace-registry/workspace-repository-status.ts";
import {ownerQueryFetch} from "../../../console-integration/server/owner-query-fetch.ts";
import {scanRegisterPage, registerPageStart, registerPageIsSplit} from "../../../console-integration/server/scan-register-page.ts";
import {readCommittedRepositoryStatus} from "./repository-registration-read.ts";
import {readRepositoryRegistrationStatus} from "../../../workspace-registry/server/workspace-registry-oos-client.ts";
import {projectRepositoryRegisterRow} from "../live-runtime/repository-custody-live-projection.ts";
import {projectRepositoryCurrentInventory} from "../live-runtime/repository-inventory-live-projection.ts";
import {repositoryMatchesSelection,repositoryRegisterStatuses,type RepositoryRegisterSelection} from "../read-model/repository-register-selection.ts";
import {listRepositoryRegisterRows,RepositoryCustodyOosError} from "./repository-custody-oos-client.ts";

export async function readRepositoryRegister(query:URLSearchParams,callerSignal?:AbortSignal,
  {readInventory = readCommittedRepositoryStatus, readCustody = listRepositoryRegisterRows,
    readRegistrations = readRepositoryRegistrationStatus} = {}){

  const owner=ownerQueryFetch(callerSignal);
  const summary = query.get("view") === "summary";
  if([...query.keys()].some(key=>!["q","status","account","cursor","view"].includes(key)||query.getAll(key).length!==1) ||
      query.has("view") && !summary || summary && query.has("status"))throw invalid();
  const selection:RepositoryRegisterSelection={query:(query.get("q")??"").trim().toLowerCase(),status:query.get("status")??"all",account:(query.get("account")??"all").toLowerCase()};
  if((query.get("q")??"").trim().length>128||!["all",...repositoryRegisterStatuses].includes(selection.status)||!/^all$|^[a-z0-9][a-z0-9-]{0,99}$/.test(selection.account))throw invalid();
  const position = decodeRepositoryPosition(query.get("cursor"));
  const summarySelection = {...selection, status:"all", view:"summary"};
  let version = position.version;
  let continuation: string | null = null;
  const totals = Object.fromEntries(repositoryRegisterStatuses.map(status => [status, 0]));

  const page=await scanRegisterPage<RepositoryWorkspaceRecord>({signal:owner.signal,summary,selection:summary ? summarySelection : selection,cursor:position.token,identity:row=>JSON.stringify([row.id,row.custody?.verifiedRequestId,row.admissionState,row.registrationReview,row.visibility]),
    readPage:async cursor=>{
      const source=await readCustody(cursor,{fetchImpl:owner.fetchImpl});
      // Registration can affect status and searchable text, but the account
      // comes from the verified provider readback and cannot change here.
      const scoped=source.records.filter(row=>selection.account==="all" ||
        row.owner.toLowerCase()===selection.account);
      const names=[...new Set(scoped.map(row=>row.workspace_owner_ref).filter((ref):ref is string=>Boolean(ref?.startsWith("repo:"))).map(ref=>ref.slice(5)))].sort();
      owner.signal.throwIfAborted();
      const [inventory, raw] = names.length ? await Promise.all([
        readInventory(names,{fetchImpl:owner.fetchImpl}), readRegistrations(names,{fetchImpl:owner.fetchImpl}),
      ]) : [null, undefined];
      owner.signal.throwIfAborted();
      const registrations=names.length ? assertRepositoryRegistrationLookup(raw,names) : undefined;
      if (inventory && registrations) {
        const sourceVersion = hash([inventory.authority.revision, registrations.mode === "current" ? registrations.instanceId : null]);
        if (version && version !== sourceVersion) throw new RepositoryCustodyOosError("Repository registration changed. Refresh the first page.", "repository_selection_changed",409);
        version = sourceVersion;
      }
      const records = scoped.map(row => projectRepositoryRegisterRow(row));
      const projected=projectRepositoryCurrentInventory(records,inventory,registrations);
      if (!summary) {
        for (const row of projected) if (repositoryMatchesSelection(row,{...selection,status:"all"})) totals[row.admissionState]++;
        continuation = source.next_cursor;
      }
      return {records:projected,next_cursor:source.next_cursor};
    },matches:row=>repositoryMatchesSelection(row,selection)});
  const next = encodeRepositoryPosition(page.next_cursor,version);
  if (summary) {
    const counts = Object.fromEntries(repositoryRegisterStatuses.map(status => [status, 0]));
    for (const record of page.records) counts[record.admissionState]++;
    return { counts, next_cursor: next };
  }
  // Count each complete native page once, even when a display page cuts it
  // short. The remaining summary starts *after* the last native page.
  const rest = continuation && registerPageStart(summarySelection,continuation);
  return {mode:"live",status:"current",error:null,records:page.records,
    page:{selection,next_cursor:next,total:null,...(!position.split ? {counts:totals, count_cursor:encodeRepositoryPosition(rest,version)} : {})}};
}

function hash(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function encodeRepositoryPosition(token: string | null, version: string | null){
  return token ? Buffer.from(JSON.stringify({token,version})).toString("base64url") : null;
}
function decodeRepositoryPosition(value: string | null): {token:string|null;version:string|null;split:boolean} {
  if(value===null) return {token:null,version:null,split:false};
  try {
    if(!/^[a-zA-Z0-9_-]{1,1400}$/.test(value)) throw invalid();
    const {token,version} = JSON.parse(Buffer.from(value,"base64url").toString());
    if(typeof token!=="string" || version!==null && (typeof version!=="string" || !/^[a-f0-9]{64}$/.test(version))) throw invalid();
    return {token,version,split:registerPageIsSplit(token)};
  } catch {throw invalid();}
}
function invalid(){return new RepositoryCustodyOosError("Select a valid repository search and page.","repository_register_selection_invalid",400);}
