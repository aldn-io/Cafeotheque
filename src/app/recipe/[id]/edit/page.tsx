import type { Metadata } from "next";
import { LANGUAGE_TAG, t } from "@/i18n";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Screen } from "@/components/Screen";
import { getCoffeeRecipes, getEquipment, getProfile, getRecipe } from "@/data/repo";
import { requireProfile } from "@/lib/auth";
import { staffFromSteps } from "@/lib/staff";
import { Editor } from "./Editor";

export const metadata: Metadata = { title: t.titles.edit };

/**
 * Someone else's recipe: write my own for this coffee, starting from it. Mine: change it, as it
 * was written (or delete it).
 */
export default function WritePage({ params }: PageProps<"/recipe/[id]/edit">) {
  return (
    <Suspense fallback={<Screen />}>
      <Write params={params} />
    </Suspense>
  );
}

async function Write({ params }: { params: PageProps<"/recipe/[id]/edit">["params"] }) {
  await requireProfile();
  const [data, equipment, profile] = await Promise.all([
    getRecipe((await params).id),
    getEquipment(),
    getProfile(),
  ]);
  if (!data) notFound();
  const { recipe: r, coffee, mine, published, stored } = data;
  const machine = equipment.find((e) => e.type === "machine");
  const grinder = equipment.find((e) => e.type === "grinder");
  // Mine stays as written; a new one is for the coffee as I have it, in beans or pre-ground.
  const entry = mine ? null : (await getCoffeeRecipes(r.coffeeId))?.entry;
  const grind = !entry ? r.grind : entry.grind === null ? null : (r.grind ?? entry.grind);
  const gear = [machine?.model, grind !== null && grinder?.model]
    .filter(Boolean)
    .join(" · ")
    .toLocaleUpperCase(LANGUAGE_TAG);

  return (
    <Editor
      coffeeId={r.coffeeId}
      backHref={`/recipe/${r.id}`}
      coffeeName={coffee.region.toLocaleUpperCase(LANGUAGE_TAG)}
      gear={gear}
      signature={profile.firstName.toLocaleUpperCase(LANGUAGE_TAG)}
      initial={{ grind, dose: r.doseG, out: r.yieldG, time: r.timeS }}
      mine={
        mine
          ? { id: r.id, published, title: r.title ?? "", staff: staffFromSteps(stored) }
          : undefined
      }
    />
  );
}
