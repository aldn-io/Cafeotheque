/**
 * Screens leaving and arriving, animated from script (React's <ViewTransition onEnter / onExit>).
 * Not in CSS: Safari 26 keeps a name's CSS animations on the side it had the first time, so they
 * would not play from the second trip on.
 */
import { NAV } from "./transitions";

/** React's instance.old / .new. */
export interface Animatable {
  animate(keyframes: Keyframe[], options?: KeyframeAnimationOptions): Animation;
}

function part(side: "old" | "new", name: string): Animatable {
  return {
    animate: (keyframes, options) =>
      document.documentElement.animate(keyframes, {
        ...options,
        pseudoElement: `::view-transition-${side}(${name})`,
      }),
  };
}

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function ms(name: string): number {
  const value = token(name);
  return value.endsWith("ms") ? parseFloat(value) : parseFloat(value) * 1000;
}

const FADE: Keyframe[] = [{ opacity: 0 }, { opacity: 1 }];
const slide = (offset: string): Keyframe[] => [{ translate: offset }, { translate: "0 0" }];
const COVER = slide("0 100%");
const SINK: Keyframe[] = [
  { translate: "0 0", opacity: 1 },
  { translate: "0 160px", opacity: 0 },
];

export interface ScreenMotion {
  /** An ink screen: it comes up over the page and goes back down. */
  cover?: boolean;
  /** A named part of the screen that sinks as it leaves and rises as it arrives (the dial), on
   * trips of type `sink`. */
  sinking?: string;
}

/** Returns the cleanup React calls once the transition is over. */
export function moveScreen(
  side: "old" | "new",
  screen: Animatable,
  types: readonly string[],
  { cover, sinking }: ScreenMotion = {},
): () => void {
  const root = document.documentElement;
  // A browser gesture (iOS swipe-back) already animated the page (TransitionGuard).
  if ("uaTransition" in root.dataset) return () => {};

  const arriving = side === "new";
  const forward = types.includes(NAV.forward);
  const back = types.includes(NAV.back);
  const sinks = types.includes(NAV.sink) ? sinking : undefined;
  const animations: Animation[] = [];
  const run = (target: Animatable, keyframes: Keyframe[], options: KeyframeAnimationOptions) =>
    animations.push(
      target.animate(keyframes, {
        fill: "both",
        direction: arriving ? "normal" : "reverse",
        ...options,
      }),
    );
  const move = { duration: ms("--dur-move"), easing: token("--ease") };

  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const fade = { duration: ms("--dur-reduced"), easing: "ease" };
    run(screen, FADE, fade);
    if (sinks) run(part(side, sinks), FADE, fade);
  } else if (cover && (forward || back)) {
    run(screen, COVER, move);
  } else if (types.includes(NAV.cover)) {
    // An ink screen moves over this one, which holds still.
  } else {
    // The arriving screen fades in over the leaving one, which fades only once covered: the
    // paper never shows between them.
    const offset = forward
      ? arriving
        ? "60px 0"
        : "-60px 0"
      : back
        ? arriving
          ? "-60px 0"
          : "60px 0"
        : "0 16px";
    run(
      screen,
      FADE,
      arriving
        ? { duration: ms("--dur-enter"), easing: "ease-out" }
        : { duration: ms("--dur-exit"), delay: ms("--dur-enter"), easing: "linear" },
    );
    run(screen, slide(offset), move);
    if (sinks) {
      run(part(side, sinks), SINK, { ...move, direction: arriving ? "reverse" : "normal" });
    }
  }
  return () => animations.forEach((a) => a.cancel());
}
