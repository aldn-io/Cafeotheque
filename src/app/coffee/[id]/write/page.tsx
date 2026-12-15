import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Screen } from "@/components/Screen";
import { getCoffeeRecipes, getEquipment, getGrindScale, getProfile } from "@/data/repo";
import { LANGUAGE_TAG, t } from "@/i18n";
import { requireProfile } from "@/lib/auth";
import { Editor } from "@/app/recipe/[id]/edit/Editor";

export const metadata: Metadata = { title: t.titles.edit };

/** Write my recipe for a coffee from scratch: an espresso, at my grind for it. */
export default function WriteForCoffeePage({ params }: PageProps<"/coffee/[id]/write">) {
  return (
    <Suspense fallback={<Screen />}>
      <Write params={params} />
    </Suspense>
  );
}

async function Write({ params }: { params: PageProps<"/coffee/[id]/write">["params"] }) {
  await requireProfile();
  const [data, equipment, profile, scale] = await Promise.all([
    getCoffeeRecipes((await params).id),
    getEquipment(),
    getProfile(),
    getGrindScale(),
  ]);
  if (!data) notFound();
  const { coffee, entry } = data;
  const machine = equipment.find((e) => e.type === "machine");
  const grinder = equipment.find((e) => e.type === "grinder");
  const grind = entry ? entry.grind : Math.round((scale.min + scale.max) / 2);
  const gear = [machine?.model, grind !== null && grinder?.model]
    .filter(Boolean)
    .join(" · ")
    .toLocaleUpperCase(LANGUAGE_TAG);

  return (
    <Editor
      coffeeId={coffee.id}
      backHref={`/coffee/${coffee.id}`}
      coffeeName={coffee.region.toLocaleUpperCase(LANGUAGE_TAG)}
      gear={gear}
      signature={profile.firstName.toLocaleUpperCase(LANGUAGE_TAG)}
      initial={{
        grind,
        dose: 18,
        out: 36,
        time: 28,
      }}
    />
  );
}
