"use client";

import type { HTMLAttributes, ReactNode } from "react";
import { useId } from "react";

import styles from "./teras-patterns.module.css";
import { cx } from "./teras-utils";

export type TerasReadoutFieldFit = "content" | "standard";
export type TerasReadoutFieldScrollHeight = "fill" | "medium" | "short" | "tall";
export type TerasReadoutFieldTreatment = "plain" | "quote";

export type TerasReadoutFieldProps = Omit<
  HTMLAttributes<HTMLElement>,
  "children"
> & {
  fit?: TerasReadoutFieldFit;
  format?: "literal";
  scrollHeight?: TerasReadoutFieldScrollHeight;
  surface?: "field";
  treatment?: TerasReadoutFieldTreatment;
  value: ReactNode;
} & ({ label: ReactNode } | { label?: never; "aria-label": string });

export function TerasReadoutField({
  className,
  fit = "standard",
  format,
  label,
  scrollHeight,
  surface,
  treatment = "plain",
  value,
  ...props
}: TerasReadoutFieldProps) {
  const labelId = useId();

  return (
    <section
      {...props}
      aria-labelledby={props["aria-labelledby"] ?? (label != null ? labelId : undefined)}
      className={cx(styles.terasReadoutField, className)}
      data-fit={fit}
      data-scroll-height={scrollHeight ?? "none"}
      data-surface={surface}
      data-treatment={treatment}
    >
      {label != null ? <span id={labelId}>{label}</span> : null}
      <div className={styles.terasReadoutFieldBox} tabIndex={scrollHeight === "fill" ? 0 : undefined}>
        {format === "literal" ? <pre className={styles.terasReadoutFieldLiteral}>{value}</pre> : value}
      </div>
    </section>
  );
}
