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

export function RepositorySetupFileReview({ files, workflowApproval }: {
  files: readonly RepositorySetupFile[];
  workflowApproval?: ReactNode;
}) {
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const selected = files.find(file => file.path === selectedPath);
  const close = () => setSelectedPath(null);

  if (!files.length) return null;

  return (
    <TerasContentTray kicker="Source review" title="Files to review"
      description="Open a file to read its exact contents and see whether the request adds, updates, or keeps it.">
      <TerasList frame="contained">
        {files.map(file => (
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
