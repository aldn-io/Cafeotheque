"use client";

import { useEffect, useSyncExternalStore, ViewTransition, type ReactNode } from "react";
import { moveScreen } from "@/lib/choreography";
import { pageCover, pageSlide } from "@/lib/transitions";

const noSubscription = () => () => {};

/** False on the server and while hydrating, true once the page runs in the browser. */
function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
}

/**
 * Page-level directional slide (forward / back); without a direction, the page rises into place.
 * `cover`: an ink screen, which comes up over the page and goes back down instead.
 *
 * Not on page load: React would animate content streamed into the first HTML too (its inline
 * script starts a transition without types), which holds the first paint for the fonts and
 * leaves the screen deaf to taps until the rise is over. So the server renders no enter.
 */
export function PageSlide({
  children,
  name,
  cover,
  sinking,
}: {
  children: ReactNode;
  name?: string;
  cover?: boolean;
  sinking?: string;
}) {
  const { enter, exit } = cover ? pageCover : pageSlide;
  const hydrated = useHydrated();
  return (
    <ViewTransition
      name={name}
      enter={hydrated ? enter : { ...enter, default: "none" }}
      exit={exit}
      default="none"
      // From script, not CSS: see lib/choreography.ts.
      onEnter={(instance, types) => moveScreen("new", instance.new, types, { cover, sinking })}
      onExit={(instance, types) => moveScreen("old", instance.old, types, { cover, sinking })}
    >
      {children}
    </ViewTransition>
  );
}

/**
 * Shared element: morphs into the element with the same name on the next screen.
 * `hold`: the same block at the same place on both screens (a header): it stays put while the
 * rest of the screen changes, and only what differs cross-fades.
 */
export function Shared({
  name,
  children,
  hold,
}: {
  name: string;
  children: ReactNode;
  hold?: boolean;
}) {
  return (
    <ViewTransition name={name} share={hold ? "hold" : "morph"} default="none">
      {children}
    </ViewTransition>
  );
}

/**
 * iOS swipe-back (and other browser gestures) already animate the page. When the browser
 * says so (`hasUAVisualTransition`), our transition is switched off for that navigation so
 * the two animations do not play on top of each other.
 */
export function TransitionGuard() {
  useEffect(() => {
    const root = document.documentElement;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onPop = (e: PopStateEvent) => {
      if (!(e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition) {
        return;
      }
      root.dataset.uaTransition = "";
      clearTimeout(timer);
      timer = setTimeout(() => delete root.dataset.uaTransition, 1000);
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      clearTimeout(timer);
    };
  }, []);
  return null;
}
