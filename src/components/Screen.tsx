import type { ReactNode } from "react";
import { PageGround } from "./PageGround";
import styles from "./Screen.module.css";
import { PageSlide } from "./Transitions";

interface ScreenProps {
  children?: ReactNode;
  /** Paper ground (default) or ink ground for the capture screens. */
  tone?: "paper" | "ink";
  /** `fixed`: exactly one viewport tall, nothing scrolls, the page does not bounce (the dial
   * screen, guided mode). */
  fit?: "flow" | "fixed";
  className?: string;
  /** Fixed view-transition name, for screens that have their own choreography (transitions.css). */
  name?: string;
  /** A still copy drawn inside another screen (the add-coffee preview under the dial): a plain
   * div, without the page's own transition. */
  bare?: boolean;
  /** For a `fixed` screen: the colour of its bottom edge (default: its tone), painted on the page
   * past that edge, where a browser's floating toolbar shows the page (iOS Safari). */
  ground?: "paper" | "ink";
  /** The colour of its top edge, when it is not its tone: behind the installed app's status bar. */
  top?: "paper" | "ink";
  sinks?: string;
}

/**
 * One phone-width screen. Wider viewports centre it. Slides in and out by navigation direction;
 * an ink screen covers the page instead.
 */
export function Screen({
  children,
  tone = "paper",
  fit = "flow",
  className,
  name,
  bare,
  ground = tone,
  top = tone,
  sinks,
}: ScreenProps) {
  const props = {
    className: [styles.screen, className].filter(Boolean).join(" "),
    "data-tone": tone,
    "data-fit": fit,
  };
  if (bare) return <div {...props}>{children}</div>;
  return (
    <PageSlide name={name} cover={tone === "ink"} sinks={sinks}>
      <main {...props}>
        <PageGround top={top} bottom={fit === "fixed" ? ground : undefined} />
        {children}
      </main>
    </PageSlide>
  );
}
