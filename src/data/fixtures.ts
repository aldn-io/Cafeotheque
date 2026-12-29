/**
 * Demo content: the mockup's coffees, equipment and recipes (see the handoff). The seed writes
 * it into the local database and unit tests read it. The content itself is in fixtures.json:
 * it is what people would write in the app, not UI text, so it is not in the catalogues.
 */
import { LOCALE } from "@/i18n";
import { wordStep, type StoredStep } from "@/lib/steps";
import data from "./fixtures.json";
import type { CollectionEntry, Coffee, Equipment, Profile, Recipe, Tasting } from "./types";

export type StoredRecipe = Omit<Recipe, "steps"> & { steps: StoredStep[] };

export const profile: Profile = { ...data.profile, lang: LOCALE.toUpperCase() } as Profile;
export const equipment = data.equipment as Equipment[];
export const coffees = data.coffees as Coffee[];
export const collection = data.collection as CollectionEntry[];
/** Coffee shown first on the dial (last one used). */
export const lastCoffeeId = data.lastCoffeeId;

/** Recipes as stored: generated steps by kind only. */
export const storedRecipes = data.recipes as StoredRecipe[];

/** Recipes as shown, in the app's language. */
export const recipes: Recipe[] = storedRecipes.map((r) => ({
  ...r,
  steps: r.steps.map((s) => wordStep(s, r)),
}));

/** Antonin's journal, latest cup first; the days are set by the seed. */
export const tastings = data.tastings.map((c) => ({
  ...c,
  brewedOn: "2026-12-29",
})) as unknown as Tasting[];
