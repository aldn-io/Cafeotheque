/**
 * The basket and the small tools: what the advice needs to know of the user's gear beyond the
 * machine and the grinder. The portafilter's diameter comes from the machine's model when it is a
 * known one; the user can always say otherwise.
 */
import type { Equipment, Kit } from "@/data/types";

export const NO_KIT: Kit = {
  wdt: null,
  leveler: null,
  puckScreen: null,
  basketMm: null,
  basketSize: null,
  basketG: null,
  basketWall: null,
};

/** How many of the small tools I have. */
export const toolsOwned = (kit: Kit) =>
  [kit.wdt, kit.leveler, kit.puckScreen].filter(Boolean).length;

/** Diameters offered to choose from. */
export const DIAMETERS = [51, 54, 57, 58] as const;
/** What a basket can be made for, in grams (supabase/migrations: kits.basket_g). */
export const BASKET_G = { min: 5, max: 30 } as const;

/** Portafilter diameters by model, as people type them; the first match wins. */
const MODELS: [RegExp, number][] = [
  [/\boracle\b|dual boiler|\b[bs]es9\d\d/i, 58],
  [/bambino|\bbarista\b|infuser|duo.?temp|\b[bs]es(45|50|81|84|87|88)\d/i, 54],
  [/dedica|specialista|stilosa/i, 51],
  [/\blelit\b.*\banna\b|\banna\b.*\blelit\b/i, 57],
  [/gaggia classic|classic (evo|pro)|silvia|\brocket\b|profitec|\becm\b|la marzocco/i, 58],
  [/\blelit\b.*(mara|bianca|elizabeth|victoria)/i, 58],
];

/** The diameter of the user's machine (the first on the shelf); null: not a known model. */
export function machineDiameter(equipment: Pick<Equipment, "type" | "brand" | "model">[]) {
  const machine = equipment.find((e) => e.type === "machine");
  if (!machine) return null;
  const name = [machine.brand, machine.model].filter(Boolean).join(" ");
  return MODELS.find(([model]) => model.test(name))?.[1] ?? null;
}

export interface DoseRange {
  /** Below and above these, the dose is wrong for the basket. */
  low: number;
  high: number;
  /** Where to go from a dose that is wrong. */
  usual: number;
  most: number;
}

/** Usual doses of a double basket by diameter: starting points, sources differ by 1 or 2 g. */
const DOUBLE: Record<number, [min: number, max: number, usual: number]> = {
  51: [14, 18, 16],
  54: [16, 20, 18],
  58: [18, 22, 18],
};
const ANY_DOUBLE = [14, 22, 18] as const;
const SINGLE = [7, 11, 9] as const;
/** A dose this close to the range still passes. */
const SLACK = 1;
/** Room a puck screen takes in the basket, in grams of coffee: doses are whole ones. */
const SCREEN = 1;

/** The doses that suit the basket: what it is made for when known, else by size and diameter. */
export function doseRange(kit: Kit, mm: number | null): DoseRange {
  const room = kit.puckScreen ? SCREEN : 0;
  if (kit.basketG !== null) {
    const g = Math.round(kit.basketG);
    return { low: g - SLACK, high: g + SLACK - room, usual: g - room, most: g + SLACK - room };
  }
  const [min, max, usual] =
    kit.basketSize === "single" ? SINGLE : (mm !== null && DOUBLE[mm]) || ANY_DOUBLE;
  return { low: min - SLACK, high: max + SLACK - room, usual, most: max - room };
}
