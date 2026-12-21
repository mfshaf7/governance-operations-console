"use client";

import { useState, type ReactNode } from "react";
import {
  TerasActionButton,
  TerasCodeEditor,
  TerasContentTray,
  TerasDialog,
  TerasList,
  TerasSignalItem,
} from "@/teras";

export type RepositorySetupFile = {
  action: "create" | "replace" | "unchanged";
  path: string;
  content: string;
};

const fileActions = { create: "Added", replace: "Updated", unchanged: "Kept" } as const;

export function RepositorySetupFileReview({ files, workflowApproval, verification = false }: {
  verification?: boolean;
  files: readonly RepositorySetupFile[];
  workflowApproval?: ReactNode;
}) {
  const [all, setAll] = useState(false);
  const changes = files.filter(file => file.action !== "unchanged");
  const visible = !verification || all ? files : changes;
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const selected = files.find(file => file.path === selectedPath);
  const close = () => setSelectedPath(null);

  if (!files.length || verification && !changes.length) return null;

  return (
    <TerasContentTray kicker="Source review" title="Files to review"
      description={verification ? "Inspect the exact files that will change before confirming." : "Open a file to read its exact contents and see whether the request adds, updates, or keeps it."}
      actions={verification && changes.length < files.length ? <TerasActionButton emphasis="secondary" onClick={() => setAll(!all)}>
        {all ? "Show changed files only" : "Show all " + files.length + " files"}</TerasActionButton> : undefined}>
      <TerasList frame="contained">
        {visible.map(file => (
          <TerasSignalItem key={file.path} label={fileActions[file.action]} title={file.path}
            ariaLabel={`View file ${file.path}`} actionLabel="View file" onSelect={() => setSelectedPath(file.path)} />
        ))}
      </TerasList>
      {workflowApproval ? <TerasContentTray kicker="GitHub workflow" title=".github/workflows/validate.yaml" actionsLayout="inline"
        description="Review this file before approving the workflow for this request." actions={workflowApproval} /> : null}
      {selected ? (
        <TerasDialog open contentOverflow="hidden" height="fill" width="standard"
          kicker="File contents" title={selected.path} description={fileActions[selected.action]}
          onClose={close} closeLabel="Close file"
          actions={<TerasActionButton emphasis="secondary" onClick={close}>Back to files</TerasActionButton>}>
          <TerasCodeEditor key={selected.path} path={selected.path} value={selected.content}
            original={selected.content} diff={false} readOnly onValueChange={() => undefined} />
        </TerasDialog>
      ) : null}
    </TerasContentTray>
  );
}
