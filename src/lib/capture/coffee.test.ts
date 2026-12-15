import { describe, expect, it } from "vitest";
import {
  applianceToDraft,
  bagToDraft,
  fitWithin,
  isValidBarcode,
  parseQuantity,
  sameCoffee,
  shortCode,
} from "./coffee";
import fakes from "./fakes.json";
import type { BagReading, CoffeeDraft } from "./schemas";

describe("capture helpers", () => {
  it("makes two-letter marker codes", () => {
    expect(shortCode("Guji")).toBe("GU");
    expect(shortCode("Él Paraíso")).toBe("EL");
    expect(shortCode("5")).toBe("XX");
  });

  it("turns a bag reading into a draft, and flags missing essentials", () => {
    const reading = {
      is_coffee_bag: true,
      name: " Yuppie ",
      region: " Tolima ",
      country: "Colombia",
      roaster: null,
      roast: "medium" as const,
      process: "",
      weight_g: 250,
      pre_ground: false,
      confidence: "high" as const,
    };
    const { draft, complete } = bagToDraft(reading, { barcode: "3760000000000", source: "photo" });
    expect(draft).toMatchObject({
      name: "Yuppie",
      region: "Tolima",
      roaster: "",
      process: null,
      weightG: 250,
    });
    expect(complete).toBe(true);

    // A blend may not say where it comes from; a coffee without a name goes by its region.
    const blend = bagToDraft({ ...reading, region: null, country: null }, { source: "photo" });
    expect(blend).toMatchObject({ complete: true, draft: { region: "", country: "" } });
    const unnamed = bagToDraft({ ...reading, name: null }, { source: "photo" });
    expect(unnamed).toMatchObject({ complete: true, draft: { name: "Tolima" } });
    const neither = bagToDraft({ ...reading, name: null, region: null }, { source: "photo" });
    expect(neither.complete).toBe(false);
  });

  it("cuts a name to what can be stored", () => {
    const reading = { ...fakes.bag, name: "Long name ".repeat(10) } as BagReading;
    expect(bagToDraft(reading, { source: "photo" }).draft.name.length).toBeLessThanOrEqual(60);
  });

  it("takes pre-ground from the photo of the bag only", () => {
    const reading = { ...fakes.bag, pre_ground: true } as BagReading;
    expect(bagToDraft(reading, { source: "photo" }).draft.preGround).toBe(true);
    expect(bagToDraft(reading, { source: "registry" }).draft.preGround).toBe(false);
  });

  it("keeps a grinder's graduation only when it makes sense", () => {
    const base = {
      is_coffee_appliance: true,
      type: "grinder" as const,
      brand: "Brand",
      model: "M54",
      kind: "meules plates 54 mm",
      usage: "espresso · filtre",
      grind_scale: { min: 0, max: 90, major_every: 10 },
      confidence: "medium" as const,
    };
    expect(applianceToDraft(base).grindScale).toEqual({ min: 0, max: 90, majorEvery: 10 });
    expect(
      applianceToDraft({ ...base, grind_scale: { min: 5, max: 5, major_every: 1 } }).grindScale,
    ).toBeNull();
    expect(applianceToDraft({ ...base, type: "machine" }).grindScale).toBeNull();
  });

  it("reads quantities", () => {
    expect(parseQuantity("250 g")).toBe(250);
    expect(parseQuantity("1 kg")).toBe(1000);
    expect(parseQuantity("0,5kg")).toBe(500);
    expect(parseQuantity("un sachet")).toBeNull();
  });

  it("checks barcode check digits", () => {
    expect(isValidBarcode("4006381333931")).toBe(true); // EAN-13
    expect(isValidBarcode("4006381333932")).toBe(false);
    expect(isValidBarcode("036000291452")).toBe(true); // UPC-A
    expect(isValidBarcode("abc")).toBe(false);
  });

  it("caps photo size for Gemini", () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1568, height: 1176 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });
});

describe("sameCoffee", () => {
  const scanned: CoffeeDraft = {
    coffeeId: "6f0c5d2a-8a3b-4c1e-9f7d-2b5e8c4a1d90",
    name: "Huila",
    region: "Huila",
    country: "Colombie",
    roaster: "",
    roast: "medium",
    process: null,
    weightG: 250,
    barcode: "4006381333931",
    source: "registry",
    preGround: false,
  };
  // The form as it opens on a scanned coffee: its own, unlinked, nothing changed yet.
  const opened: CoffeeDraft = { ...scanned, coffeeId: null, barcode: null, source: "manual" };

  it("is the same coffee while no field the form shows has changed", () => {
    expect(sameCoffee(opened, scanned)).toBe(true);
    expect(sameCoffee({ ...opened, name: " Huila " }, scanned)).toBe(true);
    expect(sameCoffee({ ...opened, preGround: true }, scanned)).toBe(true);
  });

  it("is another coffee as soon as one has", () => {
    expect(sameCoffee({ ...opened, name: "Huila maison" }, scanned)).toBe(false);
    expect(sameCoffee({ ...opened, region: "Tolima" }, scanned)).toBe(false);
    expect(sameCoffee({ ...opened, roast: "dark" }, scanned)).toBe(false);
    expect(sameCoffee({ ...opened, weightG: 500 }, scanned)).toBe(false);
    expect(sameCoffee({ ...opened, process: "Lavé" }, scanned)).toBe(false);
  });
});
