import { describe, expect, it } from "vitest";
import { fill, t } from "@/i18n";
import { wordStep } from "./steps";

const numbers = { doseG: 18, yieldG: 36, timeS: 28 };
const grindStep = { id: "a", kind: "grind" as const };

describe("wordStep", () => {
  it("words the grind step from the dose, and leaves the setting to whoever brews", () => {
    const step = wordStep(grindStep, numbers);
    expect(step.label).toBe(fill(t.steps.grind, { dose: 18 }));
    expect(step.meta).toBe(t.steps.grindMeta);
  });
});
