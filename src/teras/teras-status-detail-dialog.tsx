"use client";

import styles from "./teras-patterns.module.css";
import { TerasActionRow } from "./teras-action";
import { TerasTechnicalDetails } from "./teras-technical-details";
import { TerasDialog } from "./teras-dialog";
import { TerasMetadataList } from "./teras-metadata";
import { TerasDialogMetadata } from "./teras-dialog-metadata";
import type {
  TerasSurfaceStatusItem,
  TerasSurfaceStatusModel,
} from "./teras-types";

export function TerasStatusDetailDialog({
  activeStatus,
  model,
  onClose,
}: {
  activeStatus: TerasSurfaceStatusItem | null;
  model: TerasSurfaceStatusModel;
  onClose: () => void;
}) {
  const facts = activeStatus?.facts;
  const compactFacts = facts?.flatMap(fact =>
    typeof fact.label === "string" ? [{ label: fact.label, value: fact.value }] : [],
  );
  return (
    <TerasDialog
      contentOverflow="auto"
      height="content"
      width={model.detailWidth ?? "standard"}
      closeLabel={
        activeStatus
          ? `Close ${activeStatus.label} status details`
          : "Close status details"
      }
      description={activeStatus?.detail ?? ""}
      kicker={model.kicker}
      onClose={onClose}
      open={Boolean(activeStatus)}
      title={activeStatus ? activeStatus.detailTitle ?? `${activeStatus.label} Status` : "Status"}
    >
      {activeStatus && model.detailPresentation === "compact" && compactFacts?.length === facts?.length && compactFacts ? (
        <div data-teras-surface-status-modal={activeStatus.id}>
          <TerasDialogMetadata
            ariaLabel={`${activeStatus.label} status facts`}
            items={compactFacts}
          />
        </div>
      ) : activeStatus ? (
        <TerasMetadataList
          className={styles.terasSurfaceStatusModalFacts}
          data-teras-surface-status-modal={activeStatus.id}
          items={activeStatus.facts}
          {...(model.detailDataAttribute
            ? { [model.detailDataAttribute]: String(activeStatus.label) }
            : {})}
        />
      ) : null}
      {activeStatus?.detailActions ? <TerasActionRow>{activeStatus.detailActions}</TerasActionRow> : null}
      {activeStatus?.technicalFacts?.length ? (
        <TerasTechnicalDetails items={[]}>
          <TerasDialogMetadata ariaLabel="Technical status facts" items={activeStatus.technicalFacts} />
        </TerasTechnicalDetails>
      ) : null}
    </TerasDialog>
  );
}
