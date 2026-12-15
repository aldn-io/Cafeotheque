import "server-only";
import { getCollection, getGrindScale, getLastCoffeeId } from "@/data/repo";
import { t } from "@/i18n";
import { requireProfile } from "@/lib/auth";
import type { DialScreenProps } from "./DialScreen";

/** What the dial shows, for the home page (app/HomeLoader.tsx). */
export async function getDialProps(): Promise<DialScreenProps> {
  const user = await requireProfile();
  const [items, lastId, scale] = await Promise.all([
    getCollection(),
    getLastCoffeeId(),
    getGrindScale(),
  ]);
  return {
    items: items.map(({ coffee, entry }) => ({
      id: coffee.id,
      num: entry.num,
      shortCode: entry.shortCode,
      name: coffee.name,
      region: coffee.region,
      country: coffee.country,
      // The placeholder is no roaster: sorted last when the dial goes by roaster.
      roaster: coffee.roaster === t.common.roasterPlaceholder ? "" : coffee.roaster,
      roast: coffee.roast,
      grind: entry.grind,
    })),
    scale: { min: scale.min, max: scale.max },
    order: user.dialOrder,
    initialId: lastId,
    initial: user.firstName.charAt(0).toUpperCase(),
  };
}
