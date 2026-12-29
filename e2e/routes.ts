import { coffeeId, recipeId, tastingId } from "../scripts/seed-ids";

/** Seeded screens (scripts/seed.ts): ids are deterministic, so tests can link to them. */
/** A recipe opens in guided mode. */
export const GUJI = `/recipe/${recipeId("guji-1")}`;
/** Someone else's recipe (Camille's, same numbers as the mockup's): the editor starts a new one. */
export const GUJI_WRITE = `/recipe/${recipeId("guji-4")}/edit`;
export const MY_GUJI_EDIT = `${GUJI}/edit`;
export const ALLONGE = `/recipe/${recipeId("guji-2")}`;
/** Guji's journal, opened from the dial. */
export const GUJI_COFFEE = `/coffee/${coffeeId("guji")}`;
export const GUJI_TASTE = `${GUJI_COFFEE}/taste`;
/** Its last cup, and what to change after it. */
export const GUJI_CUP = `/tasting/${tastingId("guji-c")}`;

export const AS_CAMILLE = { storageState: "e2e/.auth/camille.json" };
export const SIGNED_OUT = { storageState: { cookies: [], origins: [] } };

/** Barcode the fake registry knows (FAKE_KNOWN_BARCODE in src/lib/capture/registry.ts). */
export const KNOWN_BARCODE = "4006381333931";
