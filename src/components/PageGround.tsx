"use client";

import { useEffect } from "react";

type Ground = "paper" | "ink";
interface Edges {
  top: Ground;
  /** Of a fixed screen only. */
  bottom?: Ground;
}

/**
 * The edges of the screens shown right now, last shown last (Next keeps visited ones mounted but
 * hidden, and swaps them).
 */
const shown: Edges[] = [];

function mark() {
  const { dataset } = document.documentElement;
  const edges = shown.at(-1);
  if (edges?.bottom) dataset.still = edges.bottom;
  else delete dataset.still;
  if (edges) dataset.top = edges.top;
  else delete dataset.top;
}

/**
 * Tells the page what the screen's edges look like (globals.css, `html[data-still]` and
 * `html[data-top]`): iOS paints around the screen with the page's own colour, under Safari's
 * floating toolbar at the bottom, and behind the status bar of the installed app at the top.
 *
 * While a fixed screen is shown (`bottom`), the page itself never moves either. A drag that
 * starts on something that does not scroll would otherwise rubber-band the whole page on iOS.
 */
export function PageGround({ top, bottom }: Edges) {
  useEffect(() => {
    const edges = { top, bottom };
    shown.push(edges);
    mark();
    return () => {
      shown.splice(shown.indexOf(edges), 1);
      mark();
    };
  }, [top, bottom]);
  return null;
}
