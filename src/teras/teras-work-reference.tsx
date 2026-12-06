import type { ReactNode } from "react";

import styles from "./teras-patterns.module.css";

const workItemType = "Epic|Feature|User story|Defect|Risk|PI Objective|Milestone|Task|Work item";
const referenceNumber = "#0*[1-9]\\d*\\b";
const numberedWorkReference = new RegExp(`(\\b(?:${workItemType})[ \\t]+${referenceNumber})`, "i");
const legacyWorkReference = new RegExp(
  `(\\b(?:${workItemType})[ \\t]+(?:${referenceNumber}|[1-9]\\d*\\b(?=[ \\t]*(?::|[-–—][ \\t]|$))))`,
  "i",
);

export function TerasWorkReference({ children }: { children: ReactNode }) {
  return <span className={styles.terasWorkReference}>{children}</span>;
}

export function renderTerasWorkReferences(value: ReactNode, includeLegacy = false): ReactNode {
  if (typeof value !== "string") return value;

  const parts = value.split(includeLegacy ? legacyWorkReference : numberedWorkReference);
  if (parts.length === 1) return value;

  return parts.map((part, index) => index % 2
    ? <TerasWorkReference key={index}>{part}</TerasWorkReference>
    : part);
}
