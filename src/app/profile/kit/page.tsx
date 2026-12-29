import type { Metadata } from "next";
import { Suspense } from "react";
import { BackLink } from "@/components/Buttons";
import { ArrowLeftIcon } from "@/components/icons";
import { Screen } from "@/components/Screen";
import { getEquipment, getKit } from "@/data/repo";
import { t } from "@/i18n";
import { requireProfile } from "@/lib/auth";
import { machineDiameter } from "@/lib/kit";
import { KitForm } from "./KitForm";
import styles from "./kit.module.css";

export const metadata: Metadata = { title: t.titles.kit };

/** My small tools and basket: what the journal's advice goes by. */
export default function KitPage() {
  return (
    <Suspense fallback={<Screen />}>
      <SmallGear />
    </Suspense>
  );
}

async function SmallGear() {
  await requireProfile();
  const [kit, equipment] = await Promise.all([getKit(), getEquipment()]);
  return (
    <Screen>
      <div className={styles.top}>
        <BackLink href="/profile" icon={<ArrowLeftIcon />}>
          {t.kit.back}
        </BackLink>
      </div>
      <header className={styles.header}>
        <p className="t-label muted">{t.kit.kicker}</p>
        <h1 className={`${styles.title} t-display`}>{t.kit.heading}</h1>
        <p className={styles.lead}>{t.kit.lead}</p>
      </header>
      <KitForm kit={kit} machineMm={machineDiameter(equipment)} />
    </Screen>
  );
}
