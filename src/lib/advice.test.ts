import { describe, expect, it } from "vitest";
import type { Kit } from "@/data/types";
import {
  advise,
  daysBetween,
  isFilter,
  nextSettings,
  type AdviceContext,
  type Judged,
} from "./advice";
import { NO_KIT } from "./kit";

const SCALE = { min: 0, max: 30, majorEvery: 5 };

/** A sour, otherwise ordinary espresso that could be better. */
const cup = (c: Partial<Judged> = {}): Judged => ({
  coffeeId: "guji",
  brewedOn: "2026-12-29",
  verdict: "bad",
  grind: 14,
  doseG: 18,
  yieldG: 36,
  timeS: 28,
  taste: "sour",
  flow: "even",
  puck: "flat",
  moisture: "dry",
  ...c,
});

/** A kit with every answer given: a double 18 g basket, no small tool. */
const KIT: Kit = {
  wdt: false,
  leveler: false,
  puckScreen: false,
  basketMm: null,
  basketSize: "double",
  basketG: null,
  basketWall: "single",
};

const after = (
  now: Partial<Judged>,
  { earlier = [], kit = {}, ...rest }: Partial<Omit<AdviceContext, "kit">> & { kit?: Partial<Kit> },
) =>
  advise({
    now: cup(now),
    earlier,
    kit: { ...KIT, ...kit },
    machineMm: 54,
    scale: SCALE,
    roastedOn: null,
    ...rest,
  });
const on = (now: Partial<Judged>, kit: Partial<Kit> = {}) => after(now, { kit });

describe("a good cup", () => {
  it("is left alone, even with a soaked, holed puck and an odd dose", () => {
    const a = on({
      verdict: "good",
      doseG: 12,
      moisture: "soaked",
      puck: "holed",
      taste: "bitter",
    });
    expect(a).toMatchObject({ id: "keep", asks: [], hints: [] });
    expect(a.change).toBeUndefined();
  });
});

describe("the dose comes first", () => {
  it("12 g in a double basket goes to 18, and the yield keeps the ratio", () => {
    const a = after({ doseG: 12, yieldG: 24, timeS: 15 }, { machineMm: 58 });
    expect(a).toMatchObject({
      id: "doseUp",
      change: { field: "dose", from: 12, to: 18 },
      also: { field: "yield", from: 24, to: 36 },
    });
  });

  it("asks which basket it is before calling a small dose wrong", () => {
    const a = on({ doseG: 9, yieldG: 18 }, { basketSize: null });
    expect(a.asks[0]).toBe("basketSize");
    expect(a.id).toBe("finer");
    expect(on({ doseG: 9, yieldG: 18 }, { basketSize: "single" }).id).toBe("finer");
    expect(on({ doseG: 9, yieldG: 18 }, { basketSize: "double" }).id).toBe("doseUp");
  });

  it("too much coffee comes down to the most the basket takes", () => {
    expect(on({ doseG: 23, yieldG: 46 })).toMatchObject({ id: "doseDown", change: { to: 20 } });
    expect(on({ doseG: 20 }, { basketG: 18 })).toMatchObject({
      id: "doseDown",
      change: { to: 19 },
    });
  });

  it("asks for the diameter only when the dose depends on it", () => {
    expect(after({ doseG: 15.5, yieldG: 31 }, { machineMm: null }).asks).toEqual(["basketMm"]);
    expect(after({ doseG: 18 }, { machineMm: null }).asks).toEqual([]);
  });

  it("the diameter I gave wins over the machine's", () => {
    expect(on({ doseG: 14, yieldG: 28 }).id).toBe("doseUp");
    expect(on({ doseG: 14, yieldG: 28 }, { basketMm: 51 }).id).toBe("finer");
  });

  it("a soaked puck asks for a gram more, once", () => {
    const soaked = { moisture: "soaked" } as const;
    expect(on(soaked)).toMatchObject({ why: "soakedPuck", change: { from: 18, to: 19 } });
    const again = after({ ...soaked, doseG: 19 }, { earlier: [cup(soaked)] });
    expect(again.id).toBe("finer");
    // The basket's own dose says more than the puck.
    expect(on(soaked, { basketG: 18 }).id).toBe("finer");
  });

  it("a machine whose good cups leave wet pucks: a wet one says nothing", () => {
    const good = cup({ verdict: "good", moisture: "soaked", grind: 14 });
    expect(after({ moisture: "soaked" }, { earlier: [good, good] }).id).toBe("finer");
  });
});

describe("how the coffee lies in the basket", () => {
  const spurts = { flow: "spurts" } as const;
  const tilted = { puck: "tilted" } as const;

  it("a tool to buy comes the second time only, and never twice", () => {
    expect(on(spurts).id).toBe("distribute");
    expect(after(spurts, { earlier: [cup(spurts)] }).id).toBe("buyWdt");
    expect(after(spurts, { earlier: [cup(spurts), cup(spurts)] }).id).toBe("finer");
    expect(on(tilted).id).toBe("level");
    expect(after(tilted, { earlier: [cup(tilted)] }).id).toBe("buyLeveler");
  });

  it("the trouble follows my hand from one coffee to the next, until a good cup", () => {
    const other = cup({ ...spurts, coffeeId: "huila" });
    expect(after(spurts, { earlier: [other] }).id).toBe("buyWdt");
    const good = cup({ verdict: "good", coffeeId: "huila" });
    expect(after(spurts, { earlier: [good, other] }).id).toBe("distribute");
  });

  it("asks about a tool only when it would help", () => {
    expect(on(spurts, { wdt: null, leveler: null }).asks).toEqual(["wdt"]);
    expect(on(tilted, { wdt: null, leveler: null }).asks).toEqual(["leveler"]);
    expect(on({}, { wdt: null, leveler: null, puckScreen: null }).asks).toEqual([]);
    // Not told yet: nothing to buy.
    expect(after(spurts, { earlier: [cup(spurts)], kit: { wdt: null } }).id).toBe("distribute");
  });

  it("with the tool: use it better, then clean the shower, then a puck screen", () => {
    const kit = { wdt: true };
    expect(on(spurts, kit).id).toBe("useWdt");
    expect(after(spurts, { kit, earlier: [cup(spurts)] }).id).toBe("cleanShower");
    expect(after(spurts, { kit, earlier: [cup(spurts), cup(spurts)] }).id).toBe("buyScreen");
    const owned = { wdt: true, puckScreen: true };
    expect(after(spurts, { kit: owned, earlier: [cup(spurts), cup(spurts)] }).id).toBe("finer");
  });

  it("bitter though it ran fast is water making channels, not a grind too fine", () => {
    const a = on({ taste: "bitter", timeS: 19 });
    expect(a).toMatchObject({ id: "distribute", why: "bitterFast" });
  });
});

describe("the grind", () => {
  it("finer for a sour cup, coarser for a bitter one, further when the time is far off", () => {
    expect(on({ timeS: 19 })).toMatchObject({
      id: "finer",
      why: "sourFast",
      change: { from: 14, to: 12 },
    });
    expect(on({ grind: 5, taste: "bitter", timeS: 50 })).toMatchObject({
      id: "coarser",
      why: "bitterSlow",
      change: { from: 5, to: 8 },
    });
  });

  it("goes by the grinder's own scale, and stops at its ends", () => {
    const fine = after({ grind: 6, timeS: 19 }, { scale: { min: 1, max: 16, majorEvery: 1 } });
    expect(fine.change).toMatchObject({ from: 6, to: 5 });
    expect(on({ grind: 1 }).change).toMatchObject({ to: 0 });
    expect(on({ grind: 0 })).toMatchObject({ id: "moreYield", why: "sourGrindDone" });
    // Set past the end: never sent the wrong way.
    expect(on({ grind: 34, taste: "bitter" }).id).toBe("lessYield");
  });

  it("closes in between a sour setting and a bitter one, then turns to the yield", () => {
    const bitter = (grind: number) => cup({ taste: "bitter", grind });
    expect(after({ grind: 14 }, { earlier: [bitter(12)] }).change).toMatchObject({ to: 13 });
    expect(after({ grind: 12.5 }, { earlier: [bitter(12)] })).toMatchObject({
      id: "moreYield",
      why: "sourGrindDone",
    });
    // Bitter from channels says nothing of the setting.
    const channels = cup({ taste: "bitter", grind: 13, timeS: 15 });
    expect(after({ grind: 14 }, { earlier: [channels] }).change).toMatchObject({ to: 12 });
  });

  it("goes back to the setting of a good cup, unless the taste points elsewhere", () => {
    const good = cup({ verdict: "good", taste: "balanced", grind: 12 });
    expect(after({ grind: 15 }, { earlier: [good] })).toMatchObject({
      id: "backToGood",
      change: { from: 15, to: 12 },
    });
    expect(after({ grind: 15, taste: "bitter" }, { earlier: [good] }).id).toBe("coarser");
    const elsewhere = { ...good, coffeeId: "huila" };
    expect(after({ grind: 15 }, { earlier: [elsewhere] }).id).toBe("finer");
  });

  it("asks for the basket's wall, as the grind depends on it", () => {
    expect(on({}, { basketWall: null }).asks).toEqual(["basketWall"]);
    expect(on({}, { basketWall: "dual" })).toMatchObject({ id: "moreYield", why: "sourDualWall" });
    const again = after({ yieldG: 42 }, { kit: { basketWall: "dual" }, earlier: [cup()] });
    expect(again.id).toBe("singleWall");
  });

  it("pre-ground coffee: never the grind", () => {
    for (const taste of ["sour", "bitter", "balanced"] as const) {
      for (const timeS of [15, 28, 50]) {
        for (const flow of ["even", "spurts", "one_side"] as const) {
          const a = on({ grind: null, taste, timeS, flow }, { basketWall: null });
          expect(a.change?.field).not.toBe("grind");
          expect(a.asks).not.toContain("basketWall");
        }
      }
    }
  });
});

describe("the yield", () => {
  it("a sour cup that ran slow goes longer instead of finer", () => {
    expect(on({ timeS: 40 })).toMatchObject({
      id: "moreYield",
      why: "sourSlow",
      change: { field: "yield", from: 36, to: 42 },
    });
  });

  it("a balanced cup that does not please goes shorter, and it ends somewhere", () => {
    expect(on({ taste: "balanced" })).toMatchObject({ id: "lessYield", why: "body" });
    expect(on({ taste: "balanced", yieldG: 23 }).id).toBe("enough");
    expect(on({ grind: null, yieldG: 56 }).id).toBe("enough");
  });
});

describe("filter coffee", () => {
  const filter = { doseG: 15, yieldG: 250, timeS: 180 };
  it("has no basket and no puck: the grind, then the yield", () => {
    const a = on(filter, NO_KIT);
    expect(a).toMatchObject({ id: "finer", why: "sour", asks: [], change: { from: 14, to: 12 } });
    expect(on({ ...filter, taste: "bitter" }).id).toBe("coarser");
    expect(on({ ...filter, grind: null }).change).toEqual({ field: "yield", from: 250, to: 275 });
  });
});

describe("beside the advice", () => {
  it("compares with the cup before, of the same coffee", () => {
    const earlier = [cup({ verdict: "good", coffeeId: "huila" }), cup({ grind: 16 })];
    expect(after({ verdict: "fair" }, { earlier }).trend).toBe("better");
    expect(after({}, { earlier }).trend).toBe("same");
    expect(on({}).trend).toBeNull();
  });

  it("says when old beans may explain a fast or wet cup", () => {
    expect(daysBetween("2026-10-01", "2026-12-29")).toBe(89);
    expect(after({ timeS: 18 }, { roastedOn: "2026-10-01" }).hints).toEqual(["staleBeans"]);
    expect(after({ timeS: 18 }, { roastedOn: "2026-12-10" }).hints).toEqual([]);
    expect(after({}, { roastedOn: "2026-10-01" }).hints).toEqual([]);
  });

  it("says when pucks that were dry come out wet", () => {
    const dry = cup({ moisture: "dryish" });
    expect(after({ moisture: "wet" }, { earlier: [dry, dry, dry] }).hints).toEqual(["wetSuddenly"]);
    expect(after({ moisture: "wet" }, { earlier: [dry, dry] }).hints).toEqual([]);
  });
});

describe("gear that may have changed since", () => {
  const dual = { basketWall: "dual" } as const;

  it("asks for the wall again once a cup's advice was about it, whatever came next", () => {
    expect(on({}, dual).asks).toEqual([]);
    for (const next of [
      {},
      { taste: "bitter" },
      { verdict: "good" },
      { coffeeId: "huila" },
    ] as const)
      expect(after(next, { kit: dual, earlier: [cup()] }).asks).toEqual(["basketWall"]);
    // Single since then: the grind sets everything again, and there is nothing left to ask.
    const changed = after({}, { kit: { basketWall: "single" }, earlier: [cup()] });
    expect(changed).toMatchObject({ id: "finer", asks: [] });
  });

  it("still dual: told once to change, then the yield, and no longer asked", () => {
    const cups = (n: number) => after({}, { kit: dual, earlier: Array<Judged>(n).fill(cup()) });
    expect([0, 1, 2, 3].map((n) => cups(n).id)).toEqual([
      "moreYield",
      "singleWall",
      "moreYield",
      "moreYield",
    ]);
    expect([0, 1, 2, 3].map((n) => cups(n).asks.length)).toEqual([0, 1, 1, 0]);
  });

  it("asks whether I got the tool the last cup's advice was to buy", () => {
    const spurts = cup({ flow: "spurts" });
    expect(after({}, { earlier: [spurts] }).asks).toEqual([]);
    expect(after({}, { earlier: [spurts, spurts] }).asks).toEqual(["wdt"]);
    const tilted = cup({ puck: "tilted" });
    expect(after({}, { earlier: [tilted, tilted] }).asks).toEqual(["leveler"]);
  });
});

describe("a cup not weighed or not timed", () => {
  it("not timed: the taste alone decides, by an ordinary step", () => {
    expect(on({ timeS: null })).toMatchObject({ id: "finer", why: "sour", change: { to: 12 } });
    expect(on({ timeS: null, taste: "bitter" })).toMatchObject({ id: "coarser", why: "bitter" });
    expect(on({ timeS: null, taste: "balanced" })).toMatchObject({ id: "lessYield", why: "body" });
  });

  it("not weighed: a yield to change has no figures, and is not said for ever", () => {
    const blind = { grind: null, yieldG: null };
    const first = on(blind);
    expect(first).toMatchObject({ id: "moreYield", why: "sourPreGround" });
    expect(first.change).toBeUndefined();
    expect(after(blind, { earlier: [cup(blind)] }).id).toBe("moreYield");
    expect(after(blind, { earlier: [cup(blind), cup(blind)] }).id).toBe("enough");
    // At other settings, it was not the yield that was tried.
    const other = cup({ ...blind, doseG: 17 });
    expect(after(blind, { earlier: [cup(blind), other] }).id).toBe("moreYield");
  });

  it("not weighed: a new dose comes alone", () => {
    const a = after({ doseG: 12, yieldG: null }, { machineMm: 58 });
    expect(a).toMatchObject({ id: "doseUp", change: { from: 12, to: 18 } });
    expect(a.also).toBeUndefined();
  });

  it("not weighed, a cup that ran for minutes is still filter coffee", () => {
    expect(isFilter({ doseG: 15, yieldG: null, timeS: 180 })).toBe(true);
    expect(isFilter({ doseG: 18, yieldG: null, timeS: 40 })).toBe(false);
    expect(isFilter({ doseG: 18, yieldG: null, timeS: null })).toBe(false);
  });

  it("stays unknown for the next cup, whose dose is a whole one", () => {
    const now = cup({ doseG: 13.5, yieldG: null, timeS: null });
    expect(nextSettings(now, { id: "keep", why: "good" })).toEqual({
      doseG: 14,
      yieldG: null,
      timeS: null,
    });
  });
});

describe("whatever the cup", () => {
  it("a change always changes something, on the scale, by whole grams", () => {
    const tastes = ["sour", "balanced", "bitter"] as const;
    for (const taste of tastes)
      for (const grind of [null, 0, 0.5, 7, 14.5, 30])
        for (const doseG of [7, 12, 18, 25])
          for (const ratio of [null, 1, 2, 3, 15])
            for (const timeS of [null, 10, 20, 28, 40, 60])
              for (const moisture of ["soaked", "dry"] as const)
                for (const basketSize of [null, "single", "double"] as const) {
                  const yieldG = ratio && doseG * ratio;
                  const now = { taste, grind, doseG, yieldG, timeS, moisture };
                  const earlier = [cup({ taste: "bitter", grind: 6 }), cup({ grind: 16 })];
                  const { change, also } = after(now, { earlier, kit: { basketSize } });
                  for (const c of [change, also]) {
                    if (!c) continue;
                    expect(c.to).not.toBe(c.from);
                    expect(c.to).toBeGreaterThanOrEqual(0);
                    if (c.field === "grind") expect(c.to).toBeLessThanOrEqual(30);
                    if (c.field === "grind") expect(Number.isInteger(c.to * 2)).toBe(true);
                    if (c.field === "dose") expect(Number.isInteger(c.to)).toBe(true);
                  }
                }
  });
});
