import type { Metadata } from "next";
import { LANGUAGE_TAG, t } from "@/i18n";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Screen } from "@/components/Screen";
import { getEquipment, getProfile, getRecipe } from "@/data/repo";
import { requireProfile } from "@/lib/auth";
import { machineLabel } from "@/lib/recipe";
import { staffFromSteps } from "@/lib/staff";
import { Editor } from "./Editor";

export const metadata: Metadata = { title: t.titles.edit };

/**
 * Someone else's recipe: write my own, starting from it. Mine: change it, as it was written (or
 * delete it).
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
    params.then(({ id }) => getRecipe(id)),
    getEquipment(),
    getProfile(),
  ]);
  if (!data) notFound();
  const { recipe: r, mine, published, stored } = data;

  return (
    <Editor
      backHref={`/recipe/${r.id}`}
      machine={machineLabel(equipment)}
      signature={profile.firstName.toLocaleUpperCase(LANGUAGE_TAG)}
      initial={{ dose: r.doseG, out: r.yieldG, time: r.timeS }}
      mine={
        mine
          ? { id: r.id, published, title: r.title ?? "", staff: staffFromSteps(stored) }
          : undefined
      }
    />
  );
}
