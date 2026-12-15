/**
 * The dial screen: geometry of the dial. It answers "which grind for this coffee?": coffees sit
 * evenly spaced around the disc from A to Z, by name or by roaster (the user's choice), so
 * finding one is like an index, and its grind setting is read at the pointer. Turning clicks from
 * one coffee to the next (a detent); the rim prints the letter where a new one starts, with short
 * notches between coffees. Only the part of the disc near the pointer is drawn, so any number of
 * coffees fits.
 */
import { LANGUAGE_TAG } from "@/i18n";

/** Degrees between two coffees on the disc. */
export const STEP = 26;
/** Short notches between two coffees. */
export const NOTCHES = 3;
/** How far from the pointer something is still drawn (the disc shows about ±50°). */
export const VISIBLE = 80;

const collator = new Intl.Collator(LANGUAGE_TAG, { sensitivity: "base", numeric: true });

/** How the dial lines coffees up (stored as profiles.dial_order). */
export const DIAL_ORDERS = ["name", "roaster"] as const;
export type DialOrder = (typeof DIAL_ORDERS)[number];

export function isDialOrder(v: unknown): v is DialOrder {
  return DIAL_ORDERS.includes(v as DialOrder);
}

/** What a coffee is filed under: its name, or its roaster ("" when unknown). */
export function indexKey(c: { name: string; roaster: string }, order: DialOrder): string {
  return order === "roaster" ? c.roaster : c.name;
}

/**
 * Dial order, from A to Z: by name, or by roaster (unknown roasters last), then by name; then by
 * N° for two coffees filed the same.
 */
export function dialOrder<T extends { name: string; roaster: string; num: number }>(
  items: T[],
  order: DialOrder = "name",
): T[] {
  const unknownLast = (a: T, b: T) =>
    order === "roaster" ? Number(!a.roaster) - Number(!b.roaster) : 0;
  return [...items].sort(
    (a, b) =>
      unknownLast(a, b) ||
      collator.compare(indexKey(a, order), indexKey(b, order)) ||
      collator.compare(a.name, b.name) ||
      a.num - b.num,
  );
}

/**
 * The index letter of a name: "Éthiopie" → "E"; "#" when it starts with no letter, "?" when there
 * is none (a coffee whose roaster is unknown).
 */
export function indexLetter(name: string): string {
  if (!name.trim()) return "?";
  const first = name.trim().normalize("NFD").replace(/\p{M}/gu, "").charAt(0);
  return /\p{L}/u.test(first) ? first.toLocaleUpperCase(LANGUAGE_TAG) : "#";
}

/** Angle of the k-th coffee on the disc, clockwise from the top, in degrees. */
export function markerAngle(k: number): number {
  return k * STEP;
}

/** Dial rotation that brings the k-th coffee under the pointer. */
export function dialRotation(k: number): number {
  return -markerAngle(k);
}

/** The coffee under the pointer for a dial rotation (while turning, and to snap on release). */
export function indexAt(rotation: number, count: number): number {
  return Math.max(0, Math.min(count - 1, Math.round(-rotation / STEP)));
}

/** How far a drag can turn: a little past the first and the last coffee. */
export function rotationBounds(count: number, overshoot = STEP / 3) {
  return { min: dialRotation(count - 1) - overshoot, max: overshoot };
}

/**
 * Notchy turning: the dial lingers at each coffee and hurries between two, like a detent.
 * Coffees stay exactly where they are; the curve's slope is lowest there (1 − strength) and
 * highest halfway (1 + strength).
 */
export function detent(rotation: number, strength = 0.75): number {
  const x = rotation / STEP;
  return (x - (strength / (2 * Math.PI)) * Math.sin(2 * Math.PI * x)) * STEP;
}

/** Whether something at `deg` on the disc is near the pointer at this rotation. */
export function nearPointer(deg: number, rotation: number): boolean {
  return Math.abs(deg + rotation) <= VISIBLE;
}

export interface Tick {
  deg: number;
  major: boolean;
  /** At a major tick, the letter where a new one starts. */
  label?: string;
}

/**
 * A long tick at each coffee, with its name's letter where a new letter starts (an index, A to Z,
 * for names in dial order); short notches between, and a few past both ends.
 */
export function rimTicks(names: string[]): Tick[] {
  const out: Tick[] = [];
  const letters = names.map(indexLetter);
  for (let k = -2; k <= names.length + 1; k++) {
    const coffee = k >= 0 && k < names.length;
    const label = coffee && (k === 0 || letters[k] !== letters[k - 1]) ? letters[k] : undefined;
    out.push({ deg: markerAngle(k), major: coffee, label });
    if (k <= names.length) {
      for (let j = 1; j <= NOTCHES; j++) {
        out.push({ deg: markerAngle(k) + (j * STEP) / (NOTCHES + 1), major: false });
      }
    }
  }
  return out;
}

/** The − / + under the pointer move the grind setting by this much. */
export const GRIND_STEP = 0.5;
/** The highest setting stored (supabase/migrations: user_coffees.grind). */
export const GRIND_MAX = 200;

/**
 * One step finer (−1) or coarser (+1), on a half step. It stops at the ends of the grinder's
 * scale (a setting already past an end can still come back).
 */
export function nudgeGrind(
  grind: number,
  direction: -1 | 1,
  scale: { min: number; max: number },
): number {
  const next = Math.round((grind + direction * GRIND_STEP) / GRIND_STEP) * GRIND_STEP;
  const low = Math.max(0, scale.min);
  const high = Math.min(GRIND_MAX, scale.max);
  if ((direction > 0 && next > high) || (direction < 0 && next < low)) return grind;
  return next;
}
