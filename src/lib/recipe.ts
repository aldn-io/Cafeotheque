/**
 * Recipe helpers shared by the lists of recipes and guided mode.
 */
import type { Recipe } from "@/data/types";
import { fill, t } from "@/i18n";
import { formatDuration } from "./format";

/** Ticket line: dose → yield and the time, or "milk" for milk drinks. */
export function ticketMeta(r: Recipe): string {
  const detail = r.withMilk ? t.recipe.milk : formatDuration(r.timeS);
  return fill(t.recipe.ticket, { dose: r.doseG, yield: r.yieldG, detail });
}

/** Display name of a recipe: its title, or the coffee's name for the default one. */
export function recipeName(r: Recipe, coffeeName: string): string {
  return r.title ?? coffeeName;
}
