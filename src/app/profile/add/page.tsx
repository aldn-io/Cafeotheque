import type { Metadata } from "next";
import { t } from "@/i18n";
import { Suspense } from "react";
import { Screen } from "@/components/Screen";
import { getEquipment } from "@/data/repo";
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
  const equipment = await getEquipment();
  return <AddEquipment slot={formatNum(equipment.length + 1)} />;
}
