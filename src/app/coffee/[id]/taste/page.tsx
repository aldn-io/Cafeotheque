import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Screen } from "@/components/Screen";
import { before, getAdviceContext } from "@/data/advice";
import { getEquipment, getJournal, getKit, getRecentTastings } from "@/data/repo";
import { t } from "@/i18n";
import { advise, nextSettings, USUAL_TIME } from "@/lib/advice";
import { requireProfile } from "@/lib/auth";
import { doseRange, machineDiameter } from "@/lib/kit";
import { TasteForm } from "./TasteForm";

export const metadata: Metadata = { title: t.titles.taste };

/** Note a cup of a coffee: was it good, how it tasted, what it was made with. */
export default function TastePage({ params }: PageProps<"/coffee/[id]/taste">) {
  return (
    <Suspense fallback={<Screen />}>
      <Taste params={params} />
    </Suspense>
  );
}

async function Taste({ params }: { params: PageProps<"/coffee/[id]/taste">["params"] }) {
  await requireProfile();
  const [journal, recent] = await Promise.all([
    params.then(({ id }) => getJournal(id)),
    getRecentTastings(),
  ]);
  if (!journal) notFound();
  const { coffee, entry, tastings } = journal;

  // The grind is the dial's; the rest, the last cup's with what was advised after it.
  const last = tastings[0];
  let settings;
  if (last) {
    const ctx = await getAdviceContext(last, before(last, recent, tastings), entry.roastedOn);
    settings = nextSettings(last, advise(ctx));
  } else {
    const [kit, equipment] = await Promise.all([getKit(), getEquipment()]);
    const { usual } = doseRange(kit, kit.basketMm ?? machineDiameter(equipment));
    // Not weighed or timed last time, whatever the coffee: not this time either.
    const [other] = recent;
    settings = {
      doseG: usual,
      yieldG: other?.yieldG === null ? null : usual * 2,
      timeS: other?.timeS === null ? null : USUAL_TIME,
    };
  }

  return (
    <TasteForm
      coffeeId={coffee.id}
      coffeeName={coffee.name}
      initial={{ ...settings, grind: entry.grind }}
      roastedOn={entry.roastedOn}
    />
  );
}
