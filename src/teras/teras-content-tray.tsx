import type { HTMLAttributes, ReactNode } from "react";

import styles from "./teras-patterns.module.css";
import { cx } from "./teras-utils";

export function TerasContentTray({
  actions,
  actionsLayout,
  children,
  className,
  description,
  descriptionFormat = "flow",
  fit = "content",
  kicker,
  title,
  tone = "default",
  ...props
}: {
  actions?: ReactNode;
  actionsLayout?: "header" | "inline";
  children?: ReactNode;
  className?: string;
  description?: ReactNode;
  descriptionFormat?: "flow" | "lines";
  fit?: "content" | "fill";
  kicker?: ReactNode;
  title?: ReactNode;
  tone?: "default" | "muted";
} & Omit<HTMLAttributes<HTMLElement>, "children" | "title">) {
  // Keep the description with its heading, independent of the control height.
  const layout = actionsLayout ?? (description ? "inline" : "header");
  const inlineActions = actions && layout === "inline";
  const heading = kicker ? <p className={styles.terasContentTrayKicker}>{kicker}</p> : null;
  const titleText = title ? <h4 className={styles.terasContentTrayTitle}>{title}</h4> : null;
  const descriptionText = description ? (
    <p className={styles.terasContentTrayDescription}>{description}</p>
  ) : null;
  return (
    <section
      className={cx(styles.terasContentTray, className)}
      data-description-format={descriptionFormat}
      data-fit={fit}
      data-tone={tone}
      {...props}
    >
      {inlineActions ? (
        <div className={styles.terasContentTrayInline}>
          <div className={styles.terasContentTrayCopy}>
            {heading}
            {titleText}
            {descriptionText}
          </div>
          <div className={styles.terasContentTrayInlineActions}>{actions}</div>
        </div>
      ) : (
        <>
          {heading}
          {title || actions ? (
            <div className={styles.terasContentTrayHeader}>
              {titleText}
              {actions ? <div className={styles.terasContentTrayActions}>{actions}</div> : null}
            </div>
          ) : null}
          {descriptionText}
        </>
      )}
      {children ? <div className={styles.terasContentTrayBody}>{children}</div> : null}
    </section>
  );
}
