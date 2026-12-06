"use client";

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
  label: string;
};

type TerasDialogMetadataTableProps = {
  ariaLabel: string;
  items: TerasDialogMetadataFact[];
};

type TerasDialogMetadataProps =
  | (TerasDialogMetadataTableProps & { presentation?: "compact"; surface?: "dark" | "soft" })
  | (TerasDialogMetadataTableProps & { presentation: "table" })
  | {
      columns?: 1 | 2 | 3;
      items: TerasMetadataItem[];
      presentation: "cards";
    };

function renderMetadataValue(item: TerasDialogMetadataFact) {
  return <TerasRecordCellText title={renderTerasWorkReferences(item.value)} description={renderTerasWorkReferences(item.detail)} />;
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
        getRowId={row => row.label}
        profile="value-matrix"
        rows={props.items}
        viewportLabel={viewportLabel}
      />
    );
  }

  return (
    <div className={cx(styles.recordTableShell, styles.terasDialogMetadataCompact)}
      aria-label={viewportLabel} data-surface={props.surface ?? "dark"} role="region" tabIndex={0}>
      <table aria-label={props.ariaLabel}>
        <tbody>
          {props.items.map(item => (
            <tr key={item.label}>
              <th scope="row">{item.label}</th>
              <td>{renderMetadataValue(item)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
