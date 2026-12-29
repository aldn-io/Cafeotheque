import { describe, expect, it } from "vitest";
import { equipment, tastings } from "@/data/fixtures";
import type { Kit } from "@/data/types";
import { fill, t } from "@/i18n";
import { advise, nextSettings, type Judged } from "./advice";
import { formatGrams } from "./format";
import { adviceWords, cupSettings, localDay } from "./journal";
import { machineDiameter, NO_KIT } from "./kit";

const cup = (c: Partial<Judged>): Judged => ({
  coffeeId: "guji",
  brewedOn: "2026-12-29",
  verdict: "bad",
  grind: 14,
  doseG: 18,
  yieldG: 36,
  timeS: 28,
  taste: "sour",
  flow: null,
  puck: null,
  moisture: null,
  ...c,
});

const scale = { min: 0, max: 30, majorEvery: 5 };

describe("the advice in words", () => {
  it("leaves no blank to fill, whatever the cup", () => {
    const kits: Kit[] = [
      NO_KIT,
      { ...NO_KIT, wdt: false, leveler: false, puckScreen: false, basketSize: "double" },
      { ...NO_KIT, wdt: true, leveler: true, puckScreen: false, basketWall: "dual" },
    ];
    const seen = new Set<string>();
    for (const verdict of ["bad", "good"] as const)
      for (const taste of ["sour", "balanced", "bitter"] as const)
        for (const flow of ["even", "one_side", "spurts"] as const)
          for (const doseG of [12, 18, 25])
            for (const timeS of [null, 15, 28, 50])
              for (const grind of [null, 0, 14])
                for (const yieldG of [null, 20, 36, 60])
                  for (const kit of kits)
                    for (const times of [0, 1, 2]) {
                      const now = cup({ verdict, taste, flow, doseG, timeS, grind, yieldG });
                      const before = kit.wdt ? [cup({ verdict: "good", grind: 10 })] : [];
                      const earlier = [...Array<Judged>(times).fill(now), ...before];
                      const ctx = { now, earlier, kit, machineMm: 54, scale, roastedOn: null };
                      const advice = advise(ctx);
                      seen.add(advice.id);
                      const { title, ...words } = adviceWords(advice, now);
                      expect(title).toBeTruthy();
                      for (const w of Object.values(words)) expect(w ?? "").not.toMatch(/[{}]/);
                    }
    // Every advice there is a title for can come up (a soaked puck aside, all of them here).
    expect([...seen].sort()).toEqual(Object.keys(t.advice.titles).sort());
  });

  it("the demo's last Guji: finer, and better than the one before", () => {
    const [now, ...earlier] = tastings;
    const machineMm = machineDiameter(equipment);
    const advice = advise({ now, earlier, kit: NO_KIT, machineMm, scale, roastedOn: null });
    expect(advice).toMatchObject({ id: "finer", trend: "better", asks: ["basketWall"] });
    expect(adviceWords(advice, now).line).toBe(fill(t.advice.lines.grind, { from: 14, to: 12 }));
  });

  it("the next cup starts from the dose and yield advised", () => {
    const now = cup({ doseG: 12, yieldG: 24 });
    const kit: Kit = { ...NO_KIT, basketSize: "double" };
    const advice = advise({ now, earlier: [], kit, machineMm: 58, scale, roastedOn: null });
    expect(nextSettings(now, advice)).toEqual({ doseG: 18, yieldG: 36, timeS: 28 });
    expect(adviceWords(advice, now).why).toContain(formatGrams(12));
  });
});

it("a cup's settings on one line, pre-ground said in words", () => {
  const weights = fill(t.journal.weights, { dose: 18, yield: 36 });
  expect(cupSettings(cup({}))).toBe(`14 · ${weights} · 28 s`);
  expect(cupSettings(cup({ grind: null }))).toBe(`${t.common.preGround} · ${weights} · 28 s`);
});

it("a cup's settings leave out what was not weighed or timed", () => {
  const weights = fill(t.journal.weights, { dose: 18, yield: 36 });
  expect(cupSettings(cup({ yieldG: null }))).toBe(`14 · ${formatGrams(18)} · 28 s`);
  expect(cupSettings(cup({ timeS: null }))).toBe(`14 · ${weights}`);
  expect(cupSettings(cup({ yieldG: null, timeS: null }))).toBe(`14 · ${formatGrams(18)}`);
});

it("a yield to change without a scale is said in words", () => {
  const now = cup({ grind: null, yieldG: null });
  const advice = advise({ now, earlier: [], kit: NO_KIT, machineMm: 54, scale, roastedOn: null });
  expect(adviceWords(advice, now)).toMatchObject({ how: t.advice.byEye.moreYield });
});

it("today is the user's day, not UTC's", () => {
  expect(localDay(new Date(2026, 0, 5, 0, 30))).toBe("2026-01-05");
  expect(localDay(new Date(2026, 11, 31, 23, 59))).toBe("2026-12-31");
});
