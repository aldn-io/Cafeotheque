import { useSyncExternalStore } from "react";
import { encode } from "uqr";

/**
 * A computer: a mouse (or trackpad) and a window wider than any phone. There the app gives way
 * to the page that sends it to a phone (components/DesktopGate.tsx); a touch screen or a narrow
 * window keeps the app. DesktopGate.module.css hides the app with the same query.
 */
export const DESKTOP_QUERY = "(hover: hover) and (pointer: fine) and (min-width: 640px)";

function subscribe(onChange: () => void) {
  const query = matchMedia(DESKTOP_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

const isDesktop = () => matchMedia(DESKTOP_QUERY).matches;

/**
 * Whether this is a computer. `unknown` stands for the answer while it cannot be asked: on the
 * server and during hydration, whose effects run before the real answer comes.
 */
export function useDesktop(unknown: boolean): boolean {
  return useSyncExternalStore(subscribe, isDesktop, () => unknown);
}

/**
 * `text` as a QR code: one SVG path of unit squares (each row's dark runs merged) on a
 * `size` × `size` grid. No quiet zone: the page leaves empty paper around the code instead.
 */
export function qrPath(text: string): { size: number; d: string } {
  const { data, size } = encode(text, { ecc: "M", border: 0 });
  let d = "";
  data.forEach((row, y) => {
    let x = 0;
    while (x < size) {
      if (!row[x]) {
        x++;
        continue;
      }
      const start = x;
      while (x < size && row[x]) x++;
      d += `M${start} ${y}h${x - start}v1h${start - x}z`;
    }
  });
  return { size, d };
}
