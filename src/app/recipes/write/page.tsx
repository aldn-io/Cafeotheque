import type { Metadata } from "next";
import { Suspense } from "react";
import { Editor } from "@/app/recipe/[id]/edit/Editor";
import { Screen } from "@/components/Screen";
import { getEquipment, getProfile } from "@/data/repo";
import { LANGUAGE_TAG, t } from "@/i18n";
import { requireProfile } from "@/lib/auth";
import { machineLabel } from "@/lib/recipe";

export const metadata: Metadata = { title: t.titles.edit };

/** Write my recipe from scratch, starting from an espresso. */
export default function WriteRecipePage() {
  return (
    <Suspense fallback={<Screen />}>
      <Write />
    </Suspense>
  );
}

async function Write() {
  await requireProfile();
  const [equipment, profile] = await Promise.all([getEquipment(), getProfile()]);

  return (
    <Editor
      backHref="/recipes"
      machine={machineLabel(equipment)}
      signature={profile.firstName.toLocaleUpperCase(LANGUAGE_TAG)}
      initial={{ dose: 18, out: 36, time: 28 }}
    />
  );
}
