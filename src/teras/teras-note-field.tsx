"use client";

import { useId } from "react";
import type { CSSProperties, ReactNode, TextareaHTMLAttributes } from "react";

import styles from "./teras-patterns.module.css";
import type { TerasFieldLabelVisibility } from "./teras-text-field";
import { cx } from "./teras-utils";

export type TerasNoteFieldDensity = "compact" | "normal";
export type TerasNoteFieldMinimumHeight = "medium" | "short" | "tall";

type TerasNoteFieldBaseProps = Omit<
  TextareaHTMLAttributes<HTMLTextAreaElement>,
  "onChange" | "rows" | "value"
> & {
  accentRgb?: string;
  className?: string;
  density?: TerasNoteFieldDensity;
  label: ReactNode;
  labelVisibility?: TerasFieldLabelVisibility;
  status?: ReactNode;
  helper?: ReactNode;
  actions?: ReactNode;
  onValueChange: (value: string) => void;
  value: string;
};

export type TerasNoteFieldProps = TerasNoteFieldBaseProps &
  (
    | {
        fill: true;
        autoGrow?: never;
        minimumHeight?: never;
      }
    | {
        fill?: false;
        autoGrow?: boolean;
        minimumHeight?: TerasNoteFieldMinimumHeight;
      }
  );

export function TerasNoteField({
  accentRgb,
  autoGrow = false,
  className,
  density = "normal",
  fill = false,
  label,
  labelVisibility = "visible",
  status,
  helper,
  actions,
  minimumHeight = "tall",
  onValueChange,
  value,
  ...props
}: TerasNoteFieldProps) {
  const labelId = useId();
  const Field = actions ? "div" : "label";
  const fieldLabel = actions
    ? <label className={styles.terasNoteFieldLabel} id={labelId} htmlFor={props.id ?? `${labelId}-input`}>{label}</label>
    : <span className={styles.terasNoteFieldLabel} id={labelId}>{label}</span>;
  const input = (
    <textarea
      id={actions ? (props.id ?? `${labelId}-input`) : props.id}
      onChange={(event) => onValueChange(event.target.value)}
      value={value}
      {...props}
      aria-labelledby={props["aria-labelledby"] ?? (!props["aria-label"] ? labelId : undefined)}
      aria-describedby={[
        props["aria-describedby"],
        status ? `${labelId}-status` : null,
        helper ? `${labelId}-help` : null,
      ].filter(Boolean).join(" ") || undefined}
    />
  );
  return (
    <Field
      className={cx(styles.terasNoteField, className)}
      data-accented={accentRgb ? "true" : "false"}
      data-auto-grow={autoGrow || undefined}
      data-density={density}
      data-fill={fill ? "true" : "false"}
      data-label-visibility={labelVisibility}
      data-minimum-height={minimumHeight}
      style={
        accentRgb
          ? ({ "--teras-field-accent-rgb": accentRgb } as CSSProperties)
          : undefined
      }
    >
      {status ? <span className={styles.terasNoteFieldHeading}>
        {fieldLabel}
        <span id={`${labelId}-status`}>{status}</span>
      </span> : fieldLabel}
      {actions ? <div className={styles.terasNoteFieldInputFrame}>
        {input}
        <div className={styles.terasNoteFieldActions}>{actions}</div>
      </div> : input}
      {helper ? <small id={`${labelId}-help`}>{helper}</small> : null}
    </Field>
  );
}
