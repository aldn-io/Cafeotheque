import { describe, expect, it } from "vitest";
import type { Kit } from "@/data/types";
import { doseRange, machineDiameter, NO_KIT } from "./kit";

const diameter = (brand: string | undefined, model: string) =>
  machineDiameter([
    { type: "grinder", model: "DF54 V4" },
    { type: "machine", brand, model },
  ]);

describe("machineDiameter", () => {
  it("knows common machines, by name or by reference", () => {
    expect(diameter("Sage", "Bambino Plus")).toBe(54);
    expect(diameter("Sage", "SES500")).toBe(54);
    expect(diameter("Breville", "BES920")).toBe(58);
    expect(diameter("Sage", "the Oracle Touch")).toBe(58);
    expect(diameter("De'Longhi", "Dedica EC685")).toBe(51);
    expect(diameter("Lelit", "Anna PL41TEM")).toBe(57);
    expect(diameter("Lelit", "Mara X")).toBe(58);
    expect(diameter(undefined, "Gaggia Classic Evo Pro")).toBe(58);
  });

  it("does not guess the others, and needs a machine", () => {
    expect(diameter("Marque", "Modèle")).toBeNull();
    expect(machineDiameter([{ type: "grinder", model: "Bambino" }])).toBeNull();
  });
});

describe("doseRange", () => {
  const kit = (k: Partial<Kit>): Kit => ({ ...NO_KIT, ...k });
  const suits = (g: number, k: Partial<Kit>, mm: number | null) => {
    const { low, high } = doseRange(kit(k), mm);
    return g >= low && g <= high;
  };

  it("12 g is too little for a double 58 mm basket, right for one made for it", () => {
    expect(suits(12, { basketSize: "double" }, 58)).toBe(false);
    expect(suits(18, { basketSize: "double" }, 58)).toBe(true);
    expect(suits(12, { basketG: 12 }, 58)).toBe(true);
  });

  it("goes by size, then diameter; a puck screen takes a little room", () => {
    expect(suits(9, { basketSize: "single" }, 54)).toBe(true);
    expect(suits(18, { basketSize: "single" }, 54)).toBe(false);
    expect(suits(14, {}, 51)).toBe(true);
    expect(suits(14, {}, 54)).toBe(false);
    expect(doseRange(kit({ puckScreen: true }), 54).most).toBe(19.5);
    expect(doseRange(kit({ basketG: 18, puckScreen: true }), 54).usual).toBe(17.5);
  });

  it("where it sends a wrong dose always suits the basket", () => {
    const sizes = [null, "single", "double"] as const;
    for (const mm of [null, 51, 54, 57, 58]) {
      for (const basketSize of sizes) {
        for (const basketG of [null, 7, 18]) {
          for (const puckScreen of [null, true]) {
            const r = doseRange(kit({ basketSize, basketG, puckScreen }), mm);
            expect(r.usual).toBeGreaterThanOrEqual(r.low);
            expect(r.usual).toBeLessThanOrEqual(r.most);
            expect(r.most).toBeLessThanOrEqual(r.high);
          }
        }
      }
    }
  });
});
