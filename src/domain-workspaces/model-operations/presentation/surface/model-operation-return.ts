import type { ModelRegistry, ModelRuntimeOperation } from "../../work-model/model-runtime-contract.ts";

type Destinations = {
  registration:(id:string,model?:string)=>void;
  profile:(capability:string)=>void;
  route:(task:string)=>void;
  versions:()=>void;
};

// Only expose a link if the current registry still identifies the destination.
// A routing.save request is a full configuration, so only its caller knows which row launched it.
export function modelOperationReturn(registry:ModelRegistry, operation:ModelRuntimeOperation,
  origin:{id:string;scope?:string;backend?:string}|null, go:Destinations, scopes:readonly string[]) {
  const {action,input} = operation.request;
  if (action === "routing.save") {
    const scope = origin?.id === operation.request_id ? origin.scope : undefined;
    if(scope && scopes.includes(scope)) return {label:"Back to workflow",resume:()=>go.route(scope)};
  }
  if (action === "routing.rollback") return {label:"View versions",resume:go.versions};
  const capability = input.capability_id;
  if (action === "profile.assign" && typeof capability === "string" &&
      registry.capabilities?.some(row=>row.capability_id===capability))
    return {label:"View profile selection",resume:()=>go.profile(capability)};
  const backend = input.backend_id ?? (origin?.id === operation.request_id ? origin.backend : undefined);
  if (typeof backend !== "string" || !registry.backends.some(row=>row.backend_id===backend)) return;
  const model = action === "model.register" && typeof input.model === "string" && Object.values(
    registry.configuration.configuration.models).some(row=>row.backend_id===backend && row.model===input.model)
    ? input.model : undefined;
  return {label:model ? "View registered model" : "View connection",resume:()=>go.registration(backend,model)};
}
