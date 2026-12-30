/**
 * What to change for the next cup, from the ones noted. Pure and worked out each time: nothing of
 * it is stored. The words are in the catalogue (t.advice), by the ids given here.
 *
 * One change at a time, else nobody knows which one worked (the yield follows the dose, to keep
 * the ratio). In this order: the dose for the basket, how the coffee lies in it, then the grind,
 * then the yield. A cup the user calls good is left alone, whatever its puck looks like. A tool to
 * buy comes only once the same trouble is back after the free way to fix it.
 *
 * Doses are whole grams. A cup may not know its yield or its time (no scale, no timer): the rules
 * that need them stay quiet, and a yield to change is then said without figures.
 */
import type { GrindScale, Kit, Taste, Tasting } from "@/data/types";
import { GRIND_MAX, GRIND_STEP } from "./dial";
import { doseRange } from "./kit";

export type AdviceId =
  | "keep"
  | "doseUp"
  | "doseDown"
  | "distribute"
  | "useWdt"
  | "buyWdt"
  | "level"
  | "useLeveler"
  | "buyLeveler"
  | "cleanShower"
  | "buyScreen"
  | "backToGood"
  | "finer"
  | "coarser"
  | "moreYield"
  | "lessYield"
  | "singleWall"
  | "enough";

export type Why =
  | "good"
  | "basketEmpty"
  | "basketFull"
  | "soakedPuck"
  | "channels"
  | "bitterFast"
  | "oneSide"
  | "stillUneven"
  | "goodBefore"
  | "sour"
  | "sourFast"
  | "sourSlow"
  | "sourPreGround"
  | "sourDualWall"
  | "sourGrindDone"
  | "bitter"
  | "bitterSlow"
  | "bitterPreGround"
  | "bitterDualWall"
  | "bitterGrindDone"
  | "fast"
  | "slow"
  | "body"
  | "dualWall"
  | "enough";

export interface Change {
  field: "grind" | "dose" | "yield";
  from: number;
  to: number;
}

/** A kit answer the rules lacked, worth asking for. */
export type KitQuestion = keyof Omit<Kit, "basketG">;
export type Hint = "staleBeans" | "wetSuddenly";
export type Trend = "better" | "worse" | "same";

/** One piece of advice, without what goes beside it. */
export interface Rule {
  id: AdviceId;
  why: Why;
  change?: Change;
  /** The yield that goes with a new dose. */
  also?: Change;
}

export interface Advice extends Rule {
  /** In the order the rules met them. */
  asks: KitQuestion[];
  hints: Hint[];
  /** Against the cup before it, of the same coffee. */
  trend: Trend | null;
}

export type Judged = Omit<Tasting, "id" | "note">;

export interface AdviceContext {
  now: Judged;
  /** Earlier cups of every coffee, latest first: my hand and my machine come with me. */
  earlier: Judged[];
  kit: Kit;
  /** The machine's portafilter, when its model is a known one (lib/kit.ts). */
  machineMm: number | null;
  scale: GrindScale;
  roastedOn: string | null;
}

/** What a first cup starts from, in seconds. */
export const USUAL_TIME = 28;
/** An espresso runs in about 25 to 30 s; outside these, the time says something. */
const FAST = 22;
const SLOW = 35;
const VERY_FAST = 16;
const VERY_SLOW = 45;
/** Yield over dose, from which a cup is filter coffee: no basket, no puck. */
const FILTER_RATIO = 6;
/** Not weighed, a cup is filter coffee past this time: no espresso runs that long. */
const FILTER_TIME = 90;
/** Ratios past which the yield has nothing more to give. */
const RATIOS = { espresso: { min: 1.2, max: 3.2 }, filter: { min: 12, max: 20 } };
/** Cups of the same coffee that still count: beans age. */
const MEMORY = 6;
const STALE_DAYS = 60;

export const isFilter = (c: Pick<Tasting, "doseG" | "yieldG" | "timeS">) =>
  c.yieldG === null ? longer(c, FILTER_TIME) : c.yieldG / c.doseG >= FILTER_RATIO;

/** Not timed, a cup is neither short nor long. */
function shorter(c: Pick<Tasting, "timeS">, seconds: number) {
  return c.timeS !== null && c.timeS < seconds;
}
function longer(c: Pick<Tasting, "timeS">, seconds: number) {
  return c.timeS !== null && c.timeS > seconds;
}

const half = (n: number) => Math.round(n / GRIND_STEP) * GRIND_STEP;
const isWet = (c: Judged) => c.moisture === "wet" || c.moisture === "soaked";

/** Water finding its own way through the coffee: spurts, holes, or bitter though it ran fast. */
const spreads = (c: Judged) =>
  !isFilter(c) &&
  (c.flow === "spurts" || c.puck === "holed" || (c.taste === "bitter" && shorter(c, FAST)));
const tilts = (c: Judged) => !isFilter(c) && (c.flow === "one_side" || c.puck === "tilted");

/** How many cups in a row, just before this one, had the same trouble. */
function run(earlier: Judged[], trouble: (c: Judged) => boolean): number {
  const end = earlier.findIndex((c) => c.verdict === "good" || !trouble(c));
  return end === -1 ? earlier.length : end;
}

/** This machine leaves a wet puck under good cups too: it means nothing here. */
function wetIsNormal(earlier: Judged[]): boolean {
  const known = earlier.filter((c) => c.verdict === "good" && c.moisture !== null);
  const wet = known.filter(isWet).length;
  return wet >= 2 && wet * 2 >= known.length;
}

export function advise(ctx: AdviceContext): Advice {
  const asks: KitQuestion[] = [];
  const before = sameCoffee(ctx);
  const gear = mayHaveChanged(ctx);
  if (gear) asks.push(gear);
  const rule = pick(ctx, before, asks);
  return { ...rule, asks, hints: hintsFor(ctx), trend: trendOf(ctx.now, before[0]) };
}

const sameCoffee = ({ now, earlier }: AdviceContext) =>
  earlier.filter((c) => c.coffeeId === now.coffeeId).slice(0, MEMORY);

/** The piece of gear an advice is about: one to get, or a basket it blames. */
export function gearOf({ id, why }: Rule): KitQuestion | null {
  if (id === "buyWdt") return "wdt";
  if (id === "buyLeveler") return "leveler";
  if (id === "buyScreen") return "puckScreen";
  const wall: Why[] = ["dualWall", "sourDualWall", "bitterDualWall"];
  return wall.includes(why) ? "basketWall" : null;
}

/**
 * What the last cup's advice said of my gear may have been done since: worth asking again before
 * going by the old answer. Not for ever: three such cups in a row, and it is there to stay.
 */
function mayHaveChanged(ctx: AdviceContext): KitQuestion | null {
  const [last, ...others] = [0, 1, 2].map((i) => {
    const now = ctx.earlier[i];
    if (!now) return null;
    const then = { ...ctx, now, earlier: ctx.earlier.slice(i + 1) };
    return gearOf(pick(then, sameCoffee(then), []));
  });
  return others.every((gear) => gear === last) ? null : last;
}

function pick(ctx: AdviceContext, before: Judged[], asks: KitQuestion[]): Rule {
  const { now } = ctx;
  if (now.verdict === "good") return { id: "keep", why: "good" };
  const inBasket = isFilter(now)
    ? null
    : (doseRule(ctx, before, asks) ?? spreadRule(ctx, asks) ?? tiltRule(ctx, asks));
  return inBasket ?? goodBeforeRule(now, before) ?? tasteRule(ctx, before, asks);
}

// ── The dose, for the basket ─────────────────────────────────────────────────

function toDose(now: Judged, to: number, id: "doseUp" | "doseDown", why: Why): Rule {
  const rule: Rule = { id, why, change: { field: "dose", from: now.doseG, to } };
  if (now.yieldG === null) return rule;
  const yieldG = Math.round((now.yieldG / now.doseG) * to);
  if (yieldG !== now.yieldG) rule.also = { field: "yield", from: now.yieldG, to: yieldG };
  return rule;
}

function doseRule(ctx: AdviceContext, before: Judged[], asks: KitQuestion[]): Rule | null {
  const { now, kit } = ctx;
  const mm = kit.basketMm ?? ctx.machineMm;
  const range = doseRange(kit, mm);
  if (kit.basketG === null && kit.basketSize === null && now.doseG < range.low) {
    // A small dose: right for a single basket, wrong for a double one.
    asks.push("basketSize");
    return null;
  }
  if (now.doseG < range.low) return toDose(now, range.usual, "doseUp", "basketEmpty");
  if (now.doseG > range.high) return toDose(now, range.most, "doseDown", "basketFull");
  // Right for some diameters only.
  if (kit.basketG === null && kit.basketSize !== "single" && mm === null) {
    if (now.doseG < 17 || now.doseG > 19) asks.push("basketMm");
  }
  // Water stays above a puck that leaves room: a little more coffee, once.
  const raised = before[0] !== undefined && now.doseG > before[0].doseG;
  const more = Math.round(now.doseG) + 1;
  if (
    now.moisture === "soaked" &&
    now.taste !== "bitter" &&
    kit.basketG === null &&
    !raised &&
    more <= range.most &&
    !wetIsNormal(ctx.earlier)
  ) {
    return toDose(now, more, "doseUp", "soakedPuck");
  }
  return null;
}

// ── How the coffee lies in the basket ────────────────────────────────────────

/** Both ways to fix it are used: what is left is the water coming in unevenly. */
function showerRule(ctx: AdviceContext, times: number, asks: KitQuestion[]): Rule | null {
  if (times === 0) return null;
  if (ctx.kit.puckScreen === null) asks.push("puckScreen");
  if (times === 1) return { id: "cleanShower", why: "stillUneven" };
  if (times === 2 && ctx.kit.puckScreen === false) return { id: "buyScreen", why: "stillUneven" };
  return null;
}

function spreadRule(ctx: AdviceContext, asks: KitQuestion[]): Rule | null {
  const { now, kit } = ctx;
  if (!spreads(now)) return null;
  const times = run(ctx.earlier, spreads);
  const why = now.flow === "spurts" || now.puck === "holed" ? "channels" : "bitterFast";
  if (kit.wdt === null) asks.push("wdt");
  if (kit.wdt) return times === 0 ? { id: "useWdt", why } : showerRule(ctx, times, asks);
  if (times === 0) return { id: "distribute", why };
  // Still there after that: the grind can calm it down.
  return times === 1 ? { id: kit.wdt === false ? "buyWdt" : "distribute", why } : null;
}

function tiltRule(ctx: AdviceContext, asks: KitQuestion[]): Rule | null {
  const { now, kit } = ctx;
  if (!tilts(now)) return null;
  const times = run(ctx.earlier, tilts);
  const why = "oneSide";
  if (kit.leveler === null) asks.push("leveler");
  if (kit.leveler) return times === 0 ? { id: "useLeveler", why } : showerRule(ctx, times, asks);
  if (times === 0) return { id: "level", why };
  return times === 1 ? { id: kit.leveler === false ? "buyLeveler" : "level", why } : null;
}

// ── The grind, then the yield ────────────────────────────────────────────────

/** Finer (−1) for a sour cup, coarser (1) for a bitter one; otherwise the time decides. */
function direction(taste: Taste | null, fast: boolean, slow: boolean): -1 | 0 | 1 {
  if (taste === "sour") return -1;
  if (taste === "bitter") return 1;
  return slow ? 1 : fast ? -1 : 0;
}

/** A good cup of this coffee at another grind, on the side the taste points to: go back to it. */
function goodBeforeRule(now: Judged, before: Judged[]): Rule | null {
  const good = before.find((c) => c.verdict === "good");
  if (!good || good.grind === null || now.grind === null || good.grind === now.grind) return null;
  const way = direction(now.taste, false, false);
  if (way !== 0 && Math.sign(good.grind - now.grind) !== way) return null;
  const change: Change = { field: "grind", from: now.grind, to: good.grind };
  return { id: "backToGood", why: "goodBefore", change };
}

/** The next setting that way; null at the end of the scale, or between two already tried. */
export function nextGrind(
  now: Judged,
  before: Judged[],
  way: -1 | 1,
  scale: GrindScale,
): number | null {
  if (now.grind === null) return null;
  const grind = now.grind;
  const far = !isFilter(now) && (shorter(now, VERY_FAST) || longer(now, VERY_SLOW));
  const step = Math.max(GRIND_STEP, half((scale.max - scale.min) / (far ? 10 : 15)));
  const low = Math.max(0, scale.min);
  const high = Math.min(GRIND_MAX, scale.max);
  let to = Math.min(high, Math.max(low, half(grind + way * step)));

  // Never as far as a setting that already tasted the other way: halfway there instead.
  const opposite: Taste = way < 0 ? "bitter" : "sour";
  const tried = before
    .filter((c) => c.taste === opposite && !spreads(c) && Math.abs(c.doseG - now.doseG) <= 1)
    .flatMap((c) => (c.grind !== null && Math.sign(c.grind - grind) === way ? [c.grind] : []))
    .sort((a, b) => Math.abs(a - grind) - Math.abs(b - grind))[0];
  if (tried !== undefined) {
    const middle = half((grind + tried) / 2);
    if (middle === tried) return null;
    to = way < 0 ? Math.max(to, middle) : Math.min(to, middle);
  }
  // Also when the setting was already past the end it is asked to move to.
  return Math.sign(to - grind) === way ? to : null;
}

/** The same taste, with nothing changed but the yield, which neither cup knows. */
const sameTrouble = (c: Judged, now: Judged) =>
  c.verdict !== "good" &&
  c.yieldG === null &&
  c.taste === now.taste &&
  c.grind === now.grind &&
  c.doseG === now.doseG;

function yieldRule(now: Judged, before: Judged[], way: -1 | 1, why: Why): Rule {
  const id = way > 0 ? "moreYield" : "lessYield";
  if (now.yieldG === null) {
    // Without a figure to tell when to stop: said twice for the same settings, that is enough.
    const said = before.slice(0, 2).filter((c) => sameTrouble(c, now));
    return said.length === 2 ? { id: "enough", why: "enough" } : { id, why };
  }
  const filter = isFilter(now);
  const by = filter ? Math.max(5, Math.round(now.yieldG / 50) * 5) : Math.round(now.doseG / 3);
  const to = now.yieldG + way * Math.max(2, by);
  const { min, max } = filter ? RATIOS.filter : RATIOS.espresso;
  const ratio = to / now.doseG;
  if (way > 0 ? ratio > max : ratio < min) return { id: "enough", why: "enough" };
  return { id, why, change: { field: "yield", from: now.yieldG, to } };
}

function tasteRule(ctx: AdviceContext, before: Judged[], asks: KitQuestion[]): Rule {
  const { now, kit, scale } = ctx;
  const espresso = !isFilter(now);
  const fast = espresso && shorter(now, FAST);
  const slow = espresso && longer(now, SLOW);
  const way = direction(now.taste, fast, slow);
  if (way === 0) return yieldRule(now, before, -1, "body");
  // Finer would choke the machine.
  if (now.taste === "sour" && slow) return yieldRule(now, before, 1, "sourSlow");

  // Without the grind, the yield does its part: longer for a sour cup, shorter for a bitter one.
  const taste = way < 0 ? "sour" : "bitter";
  const byYield = (why: Why) => yieldRule(now, before, way < 0 ? 1 : -1, why);
  if (now.grind === null) return byYield(`${taste}PreGround`);
  if (espresso && kit.basketWall === null) asks.push("basketWall");
  if (espresso && kit.basketWall === "dual") {
    // Said once, when a longer or shorter cup did not do.
    return run(before, (c) => c.taste === now.taste) === 1
      ? { id: "singleWall", why: "dualWall" }
      : byYield(`${taste}DualWall`);
  }
  const to = nextGrind(now, before, way, scale);
  if (to === null) return byYield(`${taste}GrindDone`);

  const change: Change = { field: "grind", from: now.grind, to };
  if (way < 0) {
    const why = now.taste !== "sour" ? "fast" : fast ? "sourFast" : "sour";
    return { id: "finer", why, change };
  }
  const why = now.taste !== "bitter" ? "slow" : slow ? "bitterSlow" : "bitter";
  return { id: "coarser", why, change };
}

// ── Beside the advice ────────────────────────────────────────────────────────

const DAY = 86_400_000;

/** Days from one date to another (YYYY-MM-DD). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY);
}

function hintsFor({ now, earlier, roastedOn }: AdviceContext): Hint[] {
  if (now.verdict === "good" || isFilter(now)) return [];
  const hints: Hint[] = [];
  const old = roastedOn !== null && daysBetween(roastedOn, now.brewedOn) > STALE_DAYS;
  if (old && (shorter(now, FAST) || isWet(now))) hints.push("staleBeans");
  const usual = earlier.filter((c) => c.moisture !== null).slice(0, 3);
  if (isWet(now) && usual.length === 3 && !usual.some(isWet)) hints.push("wetSuddenly");
  return hints;
}

const RANK = { bad: 0, fair: 1, good: 2 } as const;

function trendOf(now: Judged, last: Judged | undefined): Trend | null {
  if (!last) return null;
  const d = RANK[now.verdict] - RANK[last.verdict];
  return d > 0 ? "better" : d < 0 ? "worse" : "same";
}

/** What the next cup starts from: the last one's settings, with the dose and yield advised. (The
 * grind is the dial's to say.) */
export function nextSettings(
  last: Judged,
  { change, also }: Rule,
): Pick<Tasting, "doseG" | "yieldG" | "timeS"> {
  const next = { doseG: Math.round(last.doseG), yieldG: last.yieldG, timeS: last.timeS };
  for (const c of [change, also]) {
    if (c?.field === "dose") next.doseG = c.to;
    if (c?.field === "yield") next.yieldG = c.to;
  }
  return next;
}
