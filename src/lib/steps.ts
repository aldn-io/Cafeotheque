/**
 * Wording of recipe steps. The database stores the three generated steps (grind, start the
 * shot, stop) by kind only; they are worded here from the recipe's numbers, in the app's
 * language. Written steps keep their own text, with a default caption when they have no time.
 */
import type { RecipeStep, StepKind } from "@/data/types";
import { fill, t } from "@/i18n";
import { formatGrind, formatStepTime } from "./format";

/** A step as stored (recipe_steps, the seed data). */
export interface StoredStep {
  id: string;
  kind: StepKind;
  meta?: string;
  label?: string | null;
  note?: string;
  extra?: RecipeStep["extra"];
  atS?: number;
  cup?: RecipeStep["cup"];
}

/** The recipe numbers the generated steps are worded from. */
export interface StepNumbers {
  grind: number | null;
  doseG: number;
  yieldG: number;
  timeS: number;
}

export function wordStep(s: StoredStep, r: StepNumbers): RecipeStep {
  const shown = (meta: string, label: string): RecipeStep => ({
    id: s.id,
    kind: s.kind,
    meta,
    label,
    note: s.note,
    extra: s.extra,
    atS: s.atS,
    cup: s.cup,
  });
  switch (s.kind) {
    case "grind":
      if (r.grind === null) {
        return shown(
          fill(t.steps.preGroundMeta, { dose: r.doseG }),
          fill(t.steps.preGround, { dose: r.doseG }),
        );
      }
      return shown(
        fill(t.steps.grindMeta, { dose: r.doseG }),
        fill(t.steps.grind, { dose: r.doseG, grind: formatGrind(r.grind) }),
      );
    case "shot":
      return shown(formatStepTime(0), t.steps.shot);
    case "stop":
      return shown(
        fill(t.steps.stopMeta, { out: r.yieldG, time: r.timeS }),
        fill(t.steps.stop, { out: r.yieldG }),
      );
    default:
      return shown(s.meta || (s.extra ? t.steps.extra : t.steps.then), s.label ?? "");
  }
}
