import type { AdviceContext } from "@/lib/advice";
import { machineDiameter } from "@/lib/kit";
import { getEquipment, getGrindScale, getKit } from "./repo";
import type { Tasting } from "./types";

/** All the advice on a cup goes by: the cups before it, and what I have on my counter. */
export async function getAdviceContext(
  now: Tasting,
  earlier: Tasting[],
  roastedOn: string | null,
): Promise<AdviceContext> {
  const [kit, equipment, scale] = await Promise.all([getKit(), getEquipment(), getGrindScale()]);
  return { now, earlier, kit, machineMm: machineDiameter(equipment), scale, roastedOn };
}

/** The cups noted before `cup`, given my latest ones and its coffee's (both latest first). */
export function before(cup: Tasting, recent: Tasting[], ofCoffee: Tasting[]): Tasting[] {
  const cups = recent.some((c) => c.id === cup.id) ? recent : ofCoffee;
  return cups.slice(cups.findIndex((c) => c.id === cup.id) + 1);
}
