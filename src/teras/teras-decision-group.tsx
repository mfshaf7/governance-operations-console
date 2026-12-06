import type { ReactNode } from "react";

import type { TerasTone } from "./teras-types";
import styles from "./teras-decision-group.module.css";

export function TerasDecisionGroup<T extends string>({
  ariaLabel,
  options,
  selectedId,
  readOnly = false,
  onSelect,
}: {
  ariaLabel: string;
  options: readonly { id: T; label: ReactNode; description: ReactNode; tone: TerasTone }[];
  selectedId: T;
  readOnly?: boolean;
  onSelect: (id: T) => void;
}) {
  return (
    <div className={styles.decisionGroup} role="group" aria-label={ariaLabel}>
      {options.map(option => {
        const selected = selectedId === option.id;
        return (
          <button
            key={option.id}
            aria-pressed={selected}
            className={styles.decisionRow}
            data-current={selected}
            data-tone={option.tone}
            disabled={readOnly}
            onClick={() => onSelect(option.id)}
            type="button"
          >
            <span>{option.label}</span>
            <small>{option.description}</small>
            <span aria-hidden="true" className={styles.decisionBadge}>
              {readOnly ? "Locked" : selected ? "Selected" : "Select"}
            </span>
          </button>
        );
      })}
    </div>
  );
}
