/**
 * Recipe helpers shared by the lists of recipes and guided mode.
 */
import type { Equipment, Recipe } from "@/data/types";
import { fill, LANGUAGE_TAG, t } from "@/i18n";
import { formatDuration } from "./format";

/** Ticket line: dose → yield and the time, or "milk" for milk drinks. */
export function ticketMeta(r: Recipe): string {
  const detail = r.withMilk ? t.recipe.milk : formatDuration(r.timeS);
  return fill(t.recipe.ticket, { dose: r.doseG, yield: r.yieldG, detail });
}

/** Display name of a recipe. */
export function recipeName(r: Pick<Recipe, "title">): string {
  return r.title ?? t.recipe.untitled;
}

/** "BAMBINO PLUS": the machine a recipe is written on. No grinder: a recipe gives no grind. */
export function machineLabel(equipment: Pick<Equipment, "type" | "model">[]): string {
  const machine = equipment.find((e) => e.type === "machine");
  return (machine?.model ?? "").toLocaleUpperCase(LANGUAGE_TAG);
}
