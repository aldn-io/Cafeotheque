/** How a coffee's journal words its cups and the advice drawn from them. */
import type { Tasting } from "@/data/types";
import { fill, t } from "@/i18n";
import type { AdviceId, Change, Rule } from "./advice";
import { formatDuration, formatGrams, formatGrind, formatQuantity } from "./format";

type Settings = Pick<Tasting, "grind" | "doseG" | "yieldG" | "timeS">;

/** "14 · 18 → 36 g · 28 s"; without what was not weighed or timed, "14 · 18 g". */
export function cupSettings(c: Settings): string {
  return [
    c.grind === null ? t.common.preGround : formatGrind(c.grind),
    c.yieldG === null
      ? formatGrams(c.doseG)
      : fill(t.journal.weights, {
          dose: formatQuantity(c.doseG),
          yield: formatQuantity(c.yieldG),
        }),
    c.timeS !== null && formatDuration(c.timeS),
  ]
    .filter(Boolean)
    .join(" · ");
}

const show = (c: Change, n: number) => (c.field === "grind" ? formatGrind(n) : formatGrams(n));
const words = (c: Change) => ({ from: show(c, c.from), to: show(c, c.to) });

export interface AdviceWords {
  title: string;
  why: string;
  /** What to do with a tool or by hand, when it is not a setting; how much, without a scale. */
  how?: string;
  /** "14 → 12". */
  change?: string;
  /** "Go from 14 to 12". */
  line?: string;
  /** The yield that goes with a new dose. */
  also?: string;
}

export function adviceWords(advice: Rule, cup: Settings): AdviceWords {
  const { id, why, change, also } = advice;
  const hows: Partial<Record<AdviceId, string>> = change
    ? t.advice.hows
    : { ...t.advice.hows, ...t.advice.byEye };
  return {
    title: t.advice.titles[id],
    why: fill(t.advice.whys[why], {
      dose: formatGrams(cup.doseG),
      // Only cups that were timed are told about their time.
      ...(cup.timeS !== null && { time: formatDuration(cup.timeS) }),
      ...(change && words(change)),
    }),
    how: hows[id],
    change: change && fill(t.advice.change, words(change)),
    line: change && fill(t.advice.lines[change.field], words(change)),
    also: also && fill(t.advice.also, words(also)),
  };
}

/** Today where the user is (YYYY-MM-DD). In the browser only: the server is elsewhere. */
export function localDay(now = new Date()): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}
