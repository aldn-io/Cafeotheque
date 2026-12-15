"use client";

/**
 * The home page: the dial and the add-coffee screen as one page, two views stacked as one long
 * surface, the add-coffee view right under the dial (lib/lift.ts drives the drags). Lifting to add
 * a coffee and dropping back move live elements: no page load, no snapshot, the motion carries
 * on from the finger. The URL still follows (history.pushState): /add while adding, the back
 * button drops back, and /add opens straight onto the add-coffee view.
 * The camera only starts once adding is under way, and stops when the view is left.
 */
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Screen } from "@/components/Screen";
import { t } from "@/i18n";
import { ADD_COFFEE, DIAL, haptic, SurfaceContext, type Direction, type Surface } from "@/lib/lift";
import { DIAL_NAME } from "@/lib/transitions";
import type { PhotoAccess } from "@/lib/capture/access";
import { AddCoffee } from "./add/AddCoffee";
import { DialScreen, type DialScreenProps } from "./DialScreen";
import styles from "./Home.module.css";

export type View = "dial" | "add";

/** When the moving surface reaches its stop: the overshoot point of the keyframes below. */
const LANDING = 0.72;

const token = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const number = (name: string, fallback: number) => parseFloat(token(name)) || fallback;
/** A duration token in ms, whatever unit the stylesheet ends up with (minifiers turn 620ms into .62s). */
const ms = (name: string, fallback: number) => {
  const value = token(name);
  const n = parseFloat(value);
  if (!Number.isFinite(n)) return fallback;
  return value.endsWith("ms") ? n : value.endsWith("s") ? n * 1000 : n;
};
const ty = (y: number) => `translateY(${y}px)`;

export function Home({
  dial,
  nextNum,
  photos,
  initialView,
}: {
  dial: DialScreenProps;
  nextNum: string;
  photos: PhotoAccess;
  initialView: View;
}) {
  const stackRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>(initialView);
  const viewRef = useRef<View>(initialView);
  /** The camera starts once adding is under way (it asks for permission then, never on the dial). */
  const [camera, setCamera] = useState(initialView === "add");
  /** A fresh add-coffee form each time the view is left. */
  const [addKey, setAddKey] = useState(0);
  const running = useRef<Animation | null>(null);
  /** This page pushed /add onto the history, so leaving goes back rather than forward. */
  const pushed = useRef(false);
  const ignorePop = useRef(false);
  /** A coffee was just stored: fetch the page again once the URL is back on the dial. */
  const stale = useRef(false);
  const router = useRouter();

  // Going back in the history (or replacing the entry) makes Next restore the page data it kept
  // for that entry, from before the coffee was added: refresh it once the URL has settled.
  function refreshIfStale() {
    if (!stale.current) return;
    stale.current = false;
    setTimeout(() => router.refresh(), 0);
  }

  const height = () => (stackRef.current?.offsetHeight ?? 0) / 2;
  const restY = (v: View) => (v === "add" ? -height() : 0);

  function place(y: number | null) {
    const stack = stackRef.current;
    if (stack) stack.style.transform = y === null ? "" : ty(y);
  }

  function currentY() {
    const stack = stackRef.current;
    return stack ? new DOMMatrix(getComputedStyle(stack).transform).m42 : 0;
  }

  function stop() {
    running.current?.cancel();
    running.current = null;
  }

  function play(frames: Keyframe[], duration: number, then?: () => void) {
    const stack = stackRef.current;
    if (!stack) return;
    const animation = stack.animate(frames, { duration });
    running.current = animation;
    animation.finished
      .then(() => {
        if (running.current !== animation) return;
        running.current = null;
        place(null); // at rest: the view's own transform (Home.module.css)
        then?.();
      })
      .catch(() => {}); // cancelled by a new drag
  }

  function syncUrl(to: View) {
    if (to === "add") {
      if (location.pathname !== ADD_COFFEE) {
        history.pushState(null, "", ADD_COFFEE);
        pushed.current = true;
      }
    } else if (location.pathname === ADD_COFFEE) {
      if (pushed.current) {
        pushed.current = false;
        ignorePop.current = true;
        history.back(); // refreshed in onPopState, once the browser has gone back
      } else {
        history.replaceState(null, "", DIAL);
        refreshIfStale();
      }
    } else refreshIfStale();
  }

  /** Mechanical: snap up (or fall down) from `fromY`, overshoot the stop, bounce back, settle. */
  function move(to: View, fromY: number) {
    const stack = stackRef.current;
    if (!stack) return;
    const keyboard = stack.contains(document.activeElement);
    stop();
    viewRef.current = to;
    setView(to);
    setCamera(to === "add");
    syncUrl(to);
    const end = restY(to);
    place(end);
    const landed = () => to === "dial" && setAddKey((k) => k + 1);

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      play([{ transform: ty(fromY) }, { transform: ty(end) }], ms("--dur-reduced", 150), landed);
    } else {
      const up = to === "add";
      const past = up ? -number("--overshoot", 10) : number("--bounce", 14);
      const back = (up ? 1 : -1) * number("--settle", 3);
      const duration = ms("--dur-lift", 620);
      play(
        [
          { offset: 0, transform: ty(fromY), easing: token(up ? "--ease-snap" : "--ease-fall") },
          { offset: LANDING, transform: ty(end + past), easing: token("--ease-settle") },
          { offset: 0.88, transform: ty(end + back), easing: token("--ease-settle") },
          { offset: 1, transform: ty(end) },
        ],
        duration,
        landed,
      );
      setTimeout(() => haptic(8), duration * LANDING);
    }
    // From the keyboard, focus follows into the view that arrives.
    if (keyboard) {
      requestAnimationFrame(() =>
        stack
          .querySelector<HTMLElement>(`[data-view="${to}"] [data-view-focus]`)
          ?.focus({ preventScroll: true }),
      );
    }
  }

  const surface: Surface = {
    height,
    place(direction: Direction, d: number) {
      stop();
      place(direction === "up" ? -d : -height() + d);
    },
    springBack() {
      const from = currentY();
      const end = restY(viewRef.current);
      stop();
      place(end);
      play(
        [{ transform: ty(from), easing: token("--ease-spring") }, { transform: ty(end) }],
        ms("--dur-spring", 420),
      );
    },
    go(direction: Direction, d: number) {
      const to: View = direction === "up" ? "add" : "dial";
      if (to === viewRef.current) return;
      move(to, direction === "up" ? -d : -height() + d);
    },
  };

  // The back and forward buttons move the surface too.
  const onPopState = useEffectEvent(() => {
    if (ignorePop.current) {
      ignorePop.current = false;
      refreshIfStale();
      return;
    }
    const want: View = location.pathname === ADD_COFFEE ? "add" : "dial";
    if (want === viewRef.current) return;
    if (want === "add") pushed.current = true;
    move(want, restY(viewRef.current));
  });
  useEffect(() => {
    const listener = () => onPopState();
    window.addEventListener("popstate", listener);
    return () => window.removeEventListener("popstate", listener);
  }, []);

  useEffect(() => {
    document.title = view === "add" ? t.titles.addCoffee : t.meta.appName;
  }, [view]);

  return (
    <SurfaceContext value={surface}>
      <Screen
        fit="fixed"
        ground="ink"
        top={view === "add" ? "ink" : "paper"}
        className={styles.home}
        sinks={DIAL_NAME}
      >
        <div ref={stackRef} className={styles.stack} data-at={view}>
          <div
            className={`${styles.view} ${styles.dialView}`}
            data-view="dial"
            inert={view !== "dial"}
            aria-hidden={view !== "dial" || undefined}
          >
            <DialScreen key={dial.initialId} {...dial} />
          </div>
          <div
            className={`${styles.view} ${styles.addView}`}
            data-view="add"
            inert={view !== "add"}
            aria-hidden={view !== "add" || undefined}
          >
            <AddCoffee
              key={addKey}
              nextNum={nextNum}
              photos={photos}
              camera={camera}
              onStored={() => {
                stale.current = true;
                surface.go("down", 0);
              }}
            />
          </div>
        </div>
      </Screen>
    </SurfaceContext>
  );
}
