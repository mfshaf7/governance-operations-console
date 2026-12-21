"use client";

import type { ReactNode } from "react";
import { TerasActionRow } from "./teras-action";
import { TerasMetadataList, type TerasMetadataItem } from "./teras-metadata";
import {
  TerasRecordCellText,
  TerasRecordMetaText,
  TerasRecordTable,
  type TerasRecordTableColumn,
} from "./teras-record-table";
import styles from "./teras-patterns.module.css";
import { cx } from "./teras-utils";
import { renderTerasWorkReferences } from "./teras-work-reference";

export type TerasDialogMetadataFact = Pick<TerasMetadataItem, "value" | "detail"> & {
  label: ReactNode;
  tone?: TerasMetadataItem["tone"];
  title?: string;
  trailing?: ReactNode;
};

type TerasDialogMetadataTableProps = {
  ariaLabel: string;
  items: TerasDialogMetadataFact[];
};

type TerasDialogMetadataProps =
  | (TerasDialogMetadataTableProps & { presentation?: "compact"; fit?: "content"; surface?: "dark" | "soft" })
  | (TerasDialogMetadataTableProps & { presentation: "table" })
  | {
      columns?: 1 | 2 | 3;
      items: TerasMetadataItem[];
      presentation: "cards";
    };

function renderMetadataValue(item: TerasDialogMetadataFact) {
  const text = <TerasRecordCellText title={renderTerasWorkReferences(item.value)} description={renderTerasWorkReferences(item.detail)} />;
  return item.trailing ? (
    <TerasActionRow className={styles.terasMetadataWithTrailing} layout="split" end={item.trailing}>
      {text}
    </TerasActionRow>
  ) : text;
}

const columns: TerasRecordTableColumn<TerasDialogMetadataFact>[] = [
  {
    key: "field",
    header: "Field",
    intent: "secondary",
    render: row => <TerasRecordMetaText>{row.label}</TerasRecordMetaText>,
  },
  {
    key: "value",
    header: "Value",
    intent: "primary",
    render: renderMetadataValue,
  },
];

export function TerasDialogMetadata(props: TerasDialogMetadataProps) {
  if (props.presentation === "cards") {
    return <TerasMetadataList columns={props.columns} items={props.items} />;
  }

  const viewportLabel = `Scroll ${props.ariaLabel.toLowerCase()}`;
  if (props.presentation === "table") {
    return (
      <TerasRecordTable
        ariaLabel={props.ariaLabel}
        columns={columns}
        density="compact"
        getRowId={row => String(row.label)}
        profile="value-matrix"
        rows={props.items}
        viewportLabel={viewportLabel}
      />
    );
  }

  return (
    <div className={cx(styles.recordTableShell, styles.terasDialogMetadataCompact)}
      aria-label={props.fit ? undefined : viewportLabel} data-fit={props.fit} data-surface={props.surface ?? "dark"}
      role={props.fit ? undefined : "region"} tabIndex={props.fit ? undefined : 0}>
      <table aria-label={props.ariaLabel}>
        <tbody>
          {props.items.map((item, index) => (
            <tr key={index} title={item.title} data-tone={item.tone}>
              <th scope="row">{item.label}</th>
              <td>{renderMetadataValue(item)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
