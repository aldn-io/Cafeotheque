import { describe, expect, it } from "vitest";
import {
  detent,
  dialOrder,
  dialRotation,
  indexAt,
  indexKey,
  indexLetter,
  markerAngle,
  nearPointer,
  nudgeGrind,
  rimTicks,
  rotationBounds,
  STEP,
} from "./dial";

const coffees = [
  { id: "guji", name: "Guji", roaster: "Belleville", num: 1 },
  { id: "huila", name: "Huila", roaster: "", num: 2 },
  { id: "cerrado", name: "Cerrado", roaster: "Terres de Café", num: 3 },
  { id: "nyeri", name: "Nyeri", roaster: "belleville", num: 4 },
  { id: "guji-again", name: "guji", roaster: "", num: 5 },
  { id: "ethiopia", name: "Éthiopie", roaster: "Coutume", num: 6 },
];

describe("dial", () => {
  it("orders coffees from A to Z, then by N° for the same name", () => {
    expect(dialOrder(coffees).map((c) => c.id)).toEqual([
      "cerrado",
      "ethiopia",
      "guji",
      "guji-again",
      "huila",
      "nyeri",
    ]);
  });

  it("can order by roaster instead: unknown roasters last, then by name", () => {
    expect(dialOrder(coffees, "roaster").map((c) => c.id)).toEqual([
      "guji",
      "nyeri",
      "ethiopia",
      "cerrado",
      "guji-again",
      "huila",
    ]);
    expect(indexKey(coffees[0], "roaster")).toBe("Belleville");
    expect(indexKey(coffees[0], "name")).toBe("Guji");
  });

  it("gives every coffee its own stop, even on the same setting", () => {
    expect(markerAngle(2)).toBe(2 * STEP);
    expect(markerAngle(3)).toBe(3 * STEP);
    expect(dialRotation(2)).toBe(-2 * STEP);
  });

  it("knows the coffee under the pointer, and snaps to it", () => {
    expect(indexAt(-2 * STEP, 5)).toBe(2);
    expect(indexAt(-2 * STEP - STEP * 0.4, 5)).toBe(2);
    expect(indexAt(-2 * STEP - STEP * 0.6, 5)).toBe(3);
    expect(indexAt(40, 5)).toBe(0);
    expect(indexAt(-999, 5)).toBe(4);
    expect(rotationBounds(5)).toEqual({ min: -4 * STEP - STEP / 3, max: STEP / 3 });
  });

  it("turns in notches: lingers at each coffee, hurries between", () => {
    expect(detent(0)).toBeCloseTo(0);
    expect(detent(-STEP)).toBeCloseTo(-STEP);
    expect(detent(-STEP / 2)).toBeCloseTo(-STEP / 2);
    // A tenth of a step past a coffee moves the dial much less than that…
    expect(Math.abs(detent(-STEP * 0.1))).toBeLessThan(STEP * 0.05);
    // …and it never turns back.
    for (let r = -60; r < 60; r += 0.5) expect(detent(r + 0.5)).toBeGreaterThan(detent(r));
  });

  it("prints an index letter on the rim where a new letter starts, with notches between", () => {
    const ticks = rimTicks(["Cerrado", "Éthiopie", "Guji", "guji", "Huila"]);
    const majors = ticks.filter((t) => t.major);
    expect(majors.map((t) => t.label)).toEqual(["C", "E", "G", undefined, "H"]);
    expect(majors.map((t) => t.deg)).toEqual([0, STEP, 2 * STEP, 3 * STEP, 4 * STEP]);
    expect(ticks.some((t) => t.deg === STEP / 4 && !t.major)).toBe(true);
  });

  it("indexes names by their first letter", () => {
    expect(indexLetter("  yirgacheffe")).toBe("Y");
    expect(indexLetter("Ébène")).toBe("E");
    expect(indexLetter("42 Blend")).toBe("#");
    expect(indexLetter("")).toBe("?");
  });

  it("only draws what is near the pointer", () => {
    expect(nearPointer(2 * STEP, dialRotation(2))).toBe(true);
    expect(nearPointer(10 * STEP, dialRotation(2))).toBe(false);
  });

  it("nudges the grind by half steps, within the grinder's scale", () => {
    const scale = { min: 0, max: 30 };
    expect(nudgeGrind(14, 1, scale)).toBe(14.5);
    expect(nudgeGrind(14, -1, scale)).toBe(13.5);
    expect(nudgeGrind(14.3, 1, scale)).toBe(15);
    expect(nudgeGrind(30, 1, scale)).toBe(30);
    expect(nudgeGrind(0, -1, scale)).toBe(0);
    expect(nudgeGrind(45, -1, scale)).toBe(44.5);
  });
});
