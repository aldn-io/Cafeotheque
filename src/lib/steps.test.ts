import { describe, expect, it } from "vitest";
import { fill, t } from "@/i18n";
import { formatGrind } from "./format";
import { wordStep } from "./steps";

const numbers = { grind: 14, doseG: 18, yieldG: 36, timeS: 28 };
const grindStep = { id: "a", kind: "grind" as const };

describe("wordStep", () => {
  it("words the grind step from the recipe's setting", () => {
    expect(wordStep(grindStep, numbers).label).toBe(fill(t.steps.grind, { dose: 18, grind: 14 }));
  });

  it("writes half a step of grind as the app's language does", () => {
    expect(wordStep(grindStep, { ...numbers, grind: 14.5 }).label).toBe(
      fill(t.steps.grind, { dose: 18, grind: formatGrind(14.5) }),
    );
  });

  it("has no grinding to do for pre-ground coffee", () => {
    const step = wordStep(grindStep, { ...numbers, grind: null });
    expect(step.label).toBe(fill(t.steps.preGround, { dose: 18 }));
    expect(step.meta).toBe(fill(t.steps.preGroundMeta, { dose: 18 }));
  });
});
