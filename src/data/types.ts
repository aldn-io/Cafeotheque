/**
 * Domain types. They mirror the Postgres model in PLAN.md §2 so that P3 can swap
 * the fixtures for Supabase queries without touching the screens.
 */

export type Roast = "light" | "medium" | "dark";

/** A grinder's dial: values the user can set, and where long ticks + numbers go. */
export interface GrindScale {
  min: number;
  max: number;
  majorEvery: number;
}

/** Shared coffee base: one row per real coffee, whoever added it. */
export interface Coffee {
  id: string;
  name: string; // "Yuppie"
  region: string; // "Tolima"; "" when not known, as the country
  country: string; // as written on the bag, in the app's language
  roaster: string; // a placeholder until real data
  roast: Roast;
  barcode?: string;
  weightG?: number;
}

/** A coffee in one user's collection. */
export interface CollectionEntry {
  coffeeId: string;
  num: number; // N° in the user's collection
  shortCode: string; // 2 letters on the dial marker
  /** The user's setting for it, on their own grinder: what the dial answers. Null: pre-ground. */
  grind: number | null;
}

/** What the 3D cup shows at a step (0–1 except fill, 0–100). */
export interface CupState {
  fill: number;
  crema: number;
  chocolate: number;
  steam: number;
  alt: string; // canvas aria-label, e.g. "Empty cup"
}

export type ExtraObject = "chocolate";

/**
 * The three steps every recipe has (grind, start the shot, stop) and the ones people write.
 * Only written steps store their text; the others are worded from the recipe's numbers.
 */
export type StepKind = "grind" | "shot" | "stop" | "step";

/** A step as shown, in the app's language (lib/steps.ts words the generated ones). */
export interface RecipeStep {
  id: string;
  kind: StepKind;
  /** Mono caption after the step number in guided mode: "GRIND 18 G", "0:00", "→ 36 G". */
  meta: string;
  label: string;
  note?: string;
  /** Set when the step is an extra (EXTRA tag). `object` is drawn in the cup. */
  extra?: { object?: ExtraObject };
  /** Seconds from the shot start, when the step happens at a precise time (the cup follows the shot). */
  atS?: number;
  /** Explicit cup state; P2 derives it from the step's place when absent. */
  cup?: CupState;
}

/** Shared recipe. Equipment labels are snapshotted at publish time. */
export interface Recipe {
  id: string;
  num: number; // per-coffee number
  coffeeId: string;
  title?: string; // others' recipes have a title
  author: string;
  machine: string; // "Sage Bambino Plus"
  grinder: string; // "DF54 V4"
  grind: number | null; // null: written for pre-ground coffee
  doseG: number;
  yieldG: number;
  timeS: number;
  preinfusionS: number;
  withMilk?: boolean;
  steps: RecipeStep[];
}

export type EquipmentType = "machine" | "grinder" | "scale" | "kettle" | "other";

export interface Equipment {
  id: string;
  type: EquipmentType;
  brand?: string;
  model: string;
  shelfSlot: number; // 1-based position on the counter
  grindScale?: GrindScale; // grinders only
}

export interface Profile {
  firstName: string;
  authProvider: string; // "SSO"
  coffeesCount: number;
  recipesCount: number;
  units: "g";
  lang: string; // the app's language code, shown upper-case
}
