"use client";

import { useEffect, useState } from "react";
import {
  TerasContentTray, TerasEmptyState, TerasFieldStack, TerasList, TerasLoadingState,
  TerasRegisterPagination, TerasSelectableRow,
} from "@/teras";
import { useRegisterPageSize } from "../../registers/use-register-page-size.ts";
import { runtimeStates, type RuntimeInstancePage } from "../project-runtime-management-contract.ts";
import { projectRuntimeEndpoint, readRuntimeInstancePage, runtimeRequestMessage } from "../live-runtime/project-runtime-management-api.ts";
import { RuntimeOperationDetails } from "./project-runtime-operation-details.tsx";

const label = "Project instances";
type Cursor = { after: string | null; offset: number };

export function ProjectRuntimeInstances({ endpoint }: { endpoint: string }) {
  const { pageSize } = useRegisterPageSize(label);
  return <InstancePages key={pageSize} endpoint={endpoint} pageSize={pageSize} />;
}

function InstancePages({ endpoint, pageSize }: { endpoint: string; pageSize: number }) {
  const [locations, setLocations] = useState<Cursor[]>([{ after: null, offset: 0 }]);
  const [page, setPage] = useState<RuntimeInstancePage | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const location = locations[locations.length - 1];

  useEffect(() => {
    const controller = new AbortController();
    setPage(null);
    setSelected(null);
    setError(null);
    setLoading(true);
    async function readPage() {
      const first = await readRuntimeInstancePage(endpoint, Math.min(pageSize, 50), location.after, controller.signal);
      if (pageSize <= 50 || !first.next_after) return first;
      const second = await readRuntimeInstancePage(endpoint, pageSize - 50, first.next_after, controller.signal);
      return { instances: [...first.instances, ...second.instances], next_after: second.next_after };
    }
    void readPage().then(value => { if (!controller.signal.aborted) setPage(value); },
      failure => { if (!controller.signal.aborted) setError(runtimeRequestMessage(failure)); },
    ).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [endpoint, location, pageSize]);

  const current = page?.instances.find(row => row.project_ref === selected);
  const count = page?.instances.length ?? 0;
  const next = page?.next_after;
  return <TerasFieldStack spacing="normal">
    <TerasContentTray kicker="Observed runtime" title={label}
      description="These are recorded instances you can access. A saved profile or a request to make one does not create an instance.">
      {loading ? <TerasLoadingState label="Loading project instances…" skeleton="rows" /> : null}
      {error ? <TerasEmptyState>{error}</TerasEmptyState> : null}
      {page && !count ? <TerasEmptyState>{next ? "No accessible instances on this page. Continue to the next page." :
        "There are no accessible instances on this page."}</TerasEmptyState> : null}
      {page && count > 0 ? <TerasList ariaLabel={label} frame="contained" scrollHeight="medium">
        {page.instances.map((instance, index) => <div role="listitem" key={instance.project_ref}>
          <TerasSelectableRow label={instance.subject.kind === "delivery" ? `Delivery #${instance.subject.ref.slice(10)}` : "Prototype project"}
            detail={`#${location.offset + index + 1} · ${new Date(instance.operation.observed_at).toLocaleString()}`}
            status={runtimeStates[instance.operation.state]} selected={instance.project_ref === selected}
            onSelect={() => setSelected(instance.project_ref)} />
        </div>)}
      </TerasList> : null}
      <TerasRegisterPagination label={label} offset={location.offset} count={count} page={locations.length}
        pending={loading} unavailable={Boolean(error)} hasPrevious={locations.length > 1} hasNext={Boolean(next)}
        onPrevious={() => setLocations(previous => previous.length > 1 ? previous.slice(0, -1) : previous)}
        onNext={() => { if (next) setLocations(previous => [...previous, { after: next, offset: location.offset + count }]); }}
        onReset={() => setLocations([{ after: null, offset: 0 }])} />
    </TerasContentTray>
    {current ? <RuntimeOperationDetails key={current.operation.operation_id} endpoint={projectRuntimeEndpoint(current.subject)}
      project={current.project_ref} command={current.operation.command_id} operation={current.operation.operation_id} /> : null}
  </TerasFieldStack>;
}
