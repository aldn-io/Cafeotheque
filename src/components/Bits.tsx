import Link from "next/link";
import type { ReactNode } from "react";
import { fill, LANGUAGE_TAG, t } from "@/i18n";
import { origin } from "@/lib/origin";
import { FORWARD } from "@/lib/transitions";
import styles from "./Bits.module.css";

/** Accent "EXTRA" tag (or another word, e.g. the draft tag). */
export function Tag({ children = t.common.extra }: { children?: ReactNode }) {
  return <span className={styles.tag}>{children}</span>;
}

/** Context chip on the editor: ink fill or outline. */
export function Chip({ variant, children }: { variant: "ink" | "outline"; children: ReactNode }) {
  return (
    <span className={styles.chip} data-variant={variant}>
      {children}
    </span>
  );
}

/** "TOLIMA · COLOMBIE · N° 01", on one line: a long origin is cut, never the number. */
export function OriginLine({
  coffee,
  num,
  className = "t-label",
}: {
  coffee: { name: string; region: string; country: string };
  num?: string;
  className?: string;
}) {
  const places = origin(coffee).join(" · ").toLocaleUpperCase(LANGUAGE_TAG);
  const number = num && fill(t.common.number, { num });
  return (
    <span className={`${styles.originLine} ${className} muted`}>
      {places && <span className={styles.places}>{places}</span>}
      {number && <span className={styles.originNum}>{places ? ` · ${number}` : number}</span>}
    </span>
  );
}

/** A display title that may be long: up to two lines, then "…". */
export function TwoLines({ children }: { children: ReactNode }) {
  return <span className={styles.twoLines}>{children}</span>;
}

/** Settings / label row with a dotted leader: "Units ........ g". */
export function LeaderRow({
  label,
  value,
  href,
  size = "row",
}: {
  label: ReactNode;
  value: ReactNode;
  href?: string;
  size?: "row" | "compact";
}) {
  const content = (
    <>
      <span>{label}</span>
      <span className={styles.leader} aria-hidden="true" />
      <span className={styles.leaderValue}>{value}</span>
    </>
  );
  const cls = size === "row" ? styles.leaderRow : styles.leaderCompact;
  return href ? (
    <Link href={href} transitionTypes={FORWARD} className={cls}>
      {content}
    </Link>
  ) : (
    <div className={cls}>{content}</div>
  );
}

/** Small status line with an accent dot, used under viewfinders and on labels. */
export function StatusDot({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={[styles.status, "t-label-s", className].filter(Boolean).join(" ")}>
      <span className={styles.dot} aria-hidden="true" />
      {children}
    </span>
  );
}
