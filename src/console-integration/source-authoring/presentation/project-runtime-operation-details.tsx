"use client";

import { useEffect, useRef, useState } from "react";
import {
  TerasActionButton, TerasActionRow, TerasContentTray, TerasEmptyState, TerasFieldStack,
  TerasLoadingState, TerasReadoutField, TerasTechnicalDetails,
} from "@/teras";
import { runtimeStates, type RuntimeLogs, type RuntimeOperation, type RuntimeStream } from "../project-runtime-management-contract.ts";
import { readSelectedRuntimeLogs, readSelectedRuntimeOperation, runtimeRequestMessage } from "../live-runtime/project-runtime-management-api.ts";

export type RuntimeOperationSelection = {
  command: string;
  operation: string;
  project?: string;
  endpoint: string;
};

export function RuntimeOperationDetails({ endpoint, command, operation, project }: RuntimeOperationSelection) {
  const [result, setResult] = useState<RuntimeOperation | null>(null);
  const [logs, setLogs] = useState<RuntimeLogs | null>(null);
  const [stream, setStream] = useState<RuntimeStream | null>(null);
  const [reading, setReading] = useState(true);
  const [readingLogs, setReadingLogs] = useState(false);
  const [fault, setFault] = useState<string | null>(null);
  const [logFault, setLogFault] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setReading(true);
    setResult(null);
    setFault(null);
    void readSelectedRuntimeOperation(endpoint, command, operation, controller.signal).then(
      value => { if (!controller.signal.aborted) setResult(value); },
      error => { if (!controller.signal.aborted) setFault(runtimeRequestMessage(error)); },
    ).finally(() => { if (!controller.signal.aborted) setReading(false); });
    return () => controller.abort();
  }, [endpoint, command, operation, refresh]);

  useEffect(() => () => request.current?.abort(), []);

  async function showLogs(selection: RuntimeOperation, nextStream: RuntimeStream) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLogs(null);
    setLogFault(null);
    setStream(nextStream);
    setReadingLogs(true);
    try {
      const value = await readSelectedRuntimeLogs(endpoint, selection, nextStream, controller.signal);
      if (project && value.project_ref !== project) throw Error("The logs belong to another project.");
      if (!controller.signal.aborted) setLogs(value);
    } catch (error) {
      if (!controller.signal.aborted) setLogFault(runtimeRequestMessage(error));
    } finally {
      if (!controller.signal.aborted) setReadingLogs(false);
    }
  }

  return <TerasContentTray kicker="Recorded action" title="Selected result"
    description="Read the recorded outcome for this exact action and load its logs on request.">
    <TerasFieldStack spacing="normal">
      {reading ? <TerasLoadingState inline label="Reading selected result…" /> : null}
      {fault ? <TerasEmptyState>{fault}</TerasEmptyState> : null}
      {result ? <>
        <TerasReadoutField label="Result" fit="content" value={result.data_reset ? "Project data reset" :
          result.reason === "idle" ? "Stopped after inactivity" : runtimeStates[result.state]} />
        <TerasTechnicalDetails items={[
          { label: "Observed at", value: new Date(result.observed_at).toLocaleString() },
          { label: "Action reference", value: result.command_id },
          ...(result.owner_receipt_ref ? [{ label: "Platform receipt", value: result.owner_receipt_ref }] : []),
        ]} />
      </> : null}
      <TerasActionRow spacing="tight">
        <TerasActionButton emphasis="secondary" disabled={reading} onClick={() => setRefresh(value => value + 1)}>Check result</TerasActionButton>
        {result ? <>
          <TerasActionButton emphasis="secondary" disabled={readingLogs} onClick={() => void showLogs(result, "primary")}>Read app logs</TerasActionButton>
          <TerasActionButton emphasis="secondary" disabled={readingLogs} onClick={() => void showLogs(result, "api")}>Read API logs</TerasActionButton>
        </> : null}
      </TerasActionRow>
      {readingLogs ? <TerasLoadingState inline label="Reading logs for this action…" /> : null}
      {logFault ? <TerasEmptyState>{logFault}</TerasEmptyState> : null}
      {logs?.logs?.text ? <TerasReadoutField label={stream === "api" ? "API logs" : "App logs"}
        surface="field" scrollHeight="medium" value={<pre style={{ margin: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{logs.logs.text}</pre>} /> : null}
      {logs && !logs.logs?.text ? <TerasEmptyState>No logs are available for that action and stream.</TerasEmptyState> : null}
      {logs?.logs?.truncated ? <p role="status">Showing only the most recent lines within the log limit.</p> : null}
    </TerasFieldStack>
  </TerasContentTray>;
}
