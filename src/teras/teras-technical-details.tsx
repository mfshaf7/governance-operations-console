import { TerasDialogMetadata } from "./teras-dialog-metadata";
import type { ReactNode } from "react";
import type { TerasMetadataItem } from "./teras-metadata";
import styles from "./teras-patterns.module.css";

export type TerasTechnicalDetailItem = TerasMetadataItem;

export function TerasFactTable({items, ariaLabel}: {items: readonly TerasMetadataItem[]; ariaLabel: string}) {
  return <TerasDialogMetadata ariaLabel={ariaLabel} items={items.map(({actions,...fact}) => ({...fact,trailing:actions}))}/>;
}

export function TerasTechnicalDetails({ items = [], summary = "Technical details", children, onToggle, defaultOpen = false }: {
  items?: readonly TerasTechnicalDetailItem[];
  summary?: ReactNode;
  children?: ReactNode;
  onToggle?: (open: boolean) => void;
  defaultOpen?: boolean;
}) {
  return <details className={styles.terasTechnicalDetails} open={defaultOpen}
    onToggle={onToggle ? e => onToggle(e.currentTarget.open) : undefined}>
    <summary>{summary}</summary>
    <div className={styles.terasTechnicalDetailsBody}>
      {items.length ? <TerasFactTable ariaLabel={typeof summary === "string" ? summary : "Technical details"} items={items} /> : null}
      {children}
    </div>
  </details>;
}
