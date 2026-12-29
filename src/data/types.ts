/** Domain types: what data/repo.ts makes of the database rows. */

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
  roaster: string; // a placeholder when not known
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
  /** What I think of it, 1 to 5; null: not rated. */
  stars: number | null;
  /** When the bag was roasted (YYYY-MM-DD), if I said so. */
  roastedOn: string | null;
}

export type Verdict = "bad" | "fair" | "good";
export type Taste = "sour" | "balanced" | "bitter";
/** How the coffee ran out of the portafilter. */
export type Flow = "even" | "one_side" | "spurts";
/** What the spent puck looked like. */
export type Puck = "flat" | "tilted" | "holed";
export type Moisture = "soaked" | "wet" | "dryish" | "dry";

/** A cup noted in a coffee's journal. Null: not answered. */
export interface Tasting {
  id: string;
  coffeeId: string;
  /** The day, where the user was (YYYY-MM-DD). */
  brewedOn: string;
  verdict: Verdict;
  grind: number | null; // null: pre-ground
  doseG: number;
  yieldG: number | null; // null: not weighed
  timeS: number | null; // null: not timed
  taste: Taste | null;
  flow: Flow | null;
  puck: Puck | null;
  moisture: Moisture | null;
  note: string | null;
}

/** The user's small tools and basket. Null: never answered, so the app may ask. */
export interface Kit {
  wdt: boolean | null;
  leveler: boolean | null;
  puckScreen: boolean | null;
  /** Portafilter diameter; null: go by the machine's model (lib/kit.ts). */
  basketMm: number | null;
  basketSize: "single" | "double" | null;
  /** The dose the basket is made for. */
  basketG: number | null;
  basketWall: "single" | "dual" | null;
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
  /** Overrides the cup state derived from the step's place (lib/cup.ts). */
  cup?: CupState;
}

/**
 * Shared recipe, for any coffee: no grind, which depends on the coffee and the grinder. The
 * machine's label is snapshotted at publish time.
 */
export interface Recipe {
  id: string;
  num: number; // in the order they were written, everyone's
  title?: string;
  author: string;
  machine: string; // "Sage Bambino Plus"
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
  authProvider: string;
  coffeesCount: number;
  recipesCount: number; // written by me
  listedCount: number; // on the recipes page: everyone's published ones, and mine
  units: "g";
  lang: string; // the app's language code, shown upper-case
}
