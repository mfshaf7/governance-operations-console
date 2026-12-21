import type { TerasMetadataItem } from "@/teras";
import { type ProviderConnection, type ProviderConnections, type ConnectionOperation, type ConnectionReceipt } from "../../../work-model/provider-connections-contract.ts";

export function connectionMetadata(item: ProviderConnection, modelCount: number): TerasMetadataItem[] {
  return [
    { label: "Connection ID", value: item.connection_id },
    { label: "State", value: item.state.charAt(0).toUpperCase()+item.state.slice(1) },
    { label: "Stored key", value: item.credential_present ? "Present" : "None" },
    ...(modelCount ? [{ label: "Registered models", value: modelCount, detail: "Reassign routes and remove these registrations in Models & routing before removing this connection." }] : []),
  ];
}
export function connectionOperationMetadata(runtime: {
  fresh: boolean; error: string | null;  originalId: string | null; operation: ConnectionOperation | null; receipt: ConnectionReceipt | null;
}, preset: ProviderConnections["presets"][number] | undefined, item?:ProviderConnection, preview=false, modelCount=0): TerasMetadataItem[] {
  return [
    ...(item ? connectionMetadata(item, modelCount) : []),
    ...(preset ? [item ? { label: "Provider", value: preset.label, detail: preset.endpoint_origin } : {label:"Provider endpoint", value:preset.endpoint_origin},
      { label: "Model selection", value: preset.catalogue_supported ? "Choose from the provider’s model list" : "Enter the exact model ID" }] : []),
    ...((runtime.fresh || preview) && (!runtime.originalId || runtime.receipt || runtime.operation?.state==="cancelled") ? [{ label: "Next", value:
      item?.pending_operation ? "Check the pending operation before making changes." :
      item?.state === "removing" ? "Removal is in progress." :
      !item ? "Name the connection, then add the API key." :
      item.state === "disconnected" ? "Reconnect before adding a new key." :
      !item.credential_present ? "Store the provider API key to enable model verification." :
      "Register and verify a model, then choose where to use it." }] : []),
    ...(runtime.error ? [{ label: "Service response", value: runtime.error, tone: "warn" as const }] : []),
    ...(runtime.originalId ? [{ label: "Original operation", value: runtime.originalId },
      { label: "Operation result", value: runtime.receipt ? "Source confirmed · revision " + runtime.receipt.revision : runtime.operation?.state ?? "Unconfirmed" }] : []),
    ...(runtime.receipt ? [{ label: "Receipt", value: runtime.receipt.receipt_digest }] : []),
  ];
}
