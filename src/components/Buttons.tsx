import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { BACK } from "@/lib/transitions";
import styles from "./Buttons.module.css";

type LinkOrButton =
  | ({ href: string } & Omit<ComponentProps<typeof Link>, "href" | "className" | "children">)
  | ({ href?: undefined } & Omit<ComponentProps<"button">, "className" | "children">);

function cx(...c: (string | false | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

function Base({
  className,
  children,
  ...props
}: LinkOrButton & { className: string; children: ReactNode }) {
  if (props.href !== undefined) {
    return (
      <Link {...(props as ComponentProps<typeof Link>)} className={className}>
        {children}
      </Link>
    );
  }
  const { type = "button", ...rest } = props as ComponentProps<"button">;
  return (
    <button type={type} {...rest} className={className}>
      {children}
    </button>
  );
}

/** Full-width rounded action: 56 px (`m`: 52 px). Accent, ink or outline. */
export function PillButton({
  variant,
  size = "l",
  icon,
  block = true,
  children,
  ...props
}: LinkOrButton & {
  variant: "accent" | "ink" | "outline";
  size?: "l" | "m";
  icon?: ReactNode;
  block?: boolean;
  children: ReactNode;
}) {
  return (
    <Base
      {...props}
      className={cx(styles.pill, styles[variant], size === "m" && styles.m, block && styles.block)}
    >
      {icon}
      {children}
    </Base>
  );
}

/** Round icon-only control (44 px, or 56 px next to a pill). Needs a label. */
export function IconButton({
  label,
  variant = "outline",
  size = 44,
  children,
  ...props
}: LinkOrButton & {
  label: string;
  variant?: "outline" | "ghost" | "ink";
  size?: 44 | 56;
  children: ReactNode;
}) {
  return (
    <Base
      {...props}
      aria-label={label}
      className={cx(styles.icon, styles[`icon-${variant}`], size === 56 && styles.icon56)}
    >
      {children}
    </Base>
  );
}

/** Mono caps text link with a leading arrow: "← DIAL". */
export function BackLink({
  href,
  children,
  icon,
  transitionTypes = BACK,
}: {
  href: string;
  children: ReactNode;
  icon: ReactNode;
  transitionTypes?: string[];
}) {
  return (
    // Prefetched in full: the screen it returns to slides in with its content, not a blank page
    // that fills in after the slide (its data may have changed since it was left).
    <Link
      href={href}
      transitionTypes={transitionTypes}
      prefetch
      className={cx(styles.back, "t-label")}
    >
      {icon}
      {children}
    </Link>
  );
}
