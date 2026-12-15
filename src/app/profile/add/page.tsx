import type { Metadata } from "next";
import { t } from "@/i18n";
import { Suspense } from "react";
import { Screen } from "@/components/Screen";
import { getEquipment } from "@/data/repo";
import { photoAccess } from "@/lib/capture/access";
import { formatNum } from "@/lib/format";
import { AddEquipment } from "./AddEquipment";

export const metadata: Metadata = { title: t.titles.addEquipment };

/** The equipment card: Gemini identifies a photographed appliance; the result is a museum label. */
export default function AddEquipmentPage() {
  return (
    <Suspense fallback={<Screen tone="ink" />}>
      <NextSlot />
    </Suspense>
  );
}

async function NextSlot() {
  const [equipment, photos] = await Promise.all([getEquipment(), photoAccess()]);
  return <AddEquipment slot={formatNum(equipment.length + 1)} photos={photos} />;
}
