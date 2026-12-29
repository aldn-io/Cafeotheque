import type { Metadata } from "next";
import { fill, t } from "@/i18n";
import { LeaderRow } from "@/components/Bits";
import { GrinderDrawing, MachineDrawing } from "@/components/illustrations";
import { BackLink } from "@/components/Buttons";
import { ArrowLeftIcon, PlusIcon } from "@/components/icons";
import { Screen } from "@/components/Screen";
import { Shared } from "@/components/Transitions";
import { Suspense } from "react";
import { signOut } from "@/app/sign-in/actions";
import { getEquipment, getKit, getProfile } from "@/data/repo";
import { requireProfile } from "@/lib/auth";
import { photoAccess } from "@/lib/capture/access";
import type { Equipment } from "@/data/types";
import { TYPE_LABEL } from "@/lib/equipment";
import { toolsOwned } from "@/lib/kit";
import { formatNum } from "@/lib/format";
import { fitVar } from "@/lib/fit";
import { COVER_IN, shared } from "@/lib/transitions";
import Link from "next/link";
import styles from "./profile.module.css";

export const metadata: Metadata = { title: t.titles.profile };

function Drawing({ item }: { item: Equipment }) {
  const name = [item.brand, item.model].filter(Boolean).join(" ");
  if (item.type === "machine")
    return (
      <MachineDrawing
        label={fill(t.equipment.drawingOf, { drawing: t.equipment.machineDrawing, name })}
      />
    );
  if (item.type === "grinder")
    return (
      <GrinderDrawing
        label={fill(t.equipment.drawingOf, { drawing: t.equipment.grinderDrawing, name })}
      />
    );
  return null; // no drawing for the other types yet
}

/** The counter: the user's equipment on a shelf, captioned like museum pieces. */
export default function ProfilePage() {
  return (
    <Suspense fallback={<Screen />}>
      <Profile />
    </Suspense>
  );
}

async function Profile() {
  await requireProfile();
  const [profile, equipment, kit, access] = await Promise.all([
    getProfile(),
    getEquipment(),
    getKit(),
    photoAccess(),
  ]);
  const photos = access === "allowed";
  const nextSlot = equipment.length + 1;

  return (
    <Screen>
      <header className={styles.header}>
        <div className={styles.back}>
          <BackLink href="/" icon={<ArrowLeftIcon />}>
            {t.profile.back}
          </BackLink>
        </div>
        <p className="t-label muted">{t.profile.of}</p>
        <h1 className={`${styles.name} t-display`} style={fitVar(profile.firstName)}>
          {profile.firstName}
        </h1>
        <p className={styles.stats}>
          {fill(t.profile.stats, {
            provider: profile.authProvider,
            coffees: profile.coffeesCount,
            recipes: profile.recipesCount,
          })}
        </p>
      </header>

      <div className={styles.shelfScroll}>
        <ul className={styles.shelf} aria-label={t.profile.shelf}>
          {equipment.map((item) => (
            <li key={item.id} className={styles.piece} data-type={item.type}>
              <div className={styles.stand}>
                <Drawing item={item} />
              </div>
              <p className={styles.caption}>
                <span className="t-label-xs muted">
                  {fill(t.addEquipment.caption, {
                    slot: formatNum(item.shelfSlot),
                    type: TYPE_LABEL[item.type],
                  })}
                </span>
                <span className={`${styles.model} t-display`}>
                  {[item.brand, item.model].filter(Boolean).join(" ")}
                </span>
              </p>
            </li>
          ))}
          <li className={styles.piece} data-type="empty">
            <div className={styles.stand}>
              <Shared name={shared.shelfSlot}>
                <Link
                  href="/profile/add"
                  transitionTypes={COVER_IN}
                  aria-label={photos ? t.profile.addPhoto : t.profile.addByHand}
                  className={styles.empty}
                >
                  <span className={styles.plus}>
                    <PlusIcon size={22} strokeWidth={2.2} />
                  </span>
                </Link>
              </Shared>
            </div>
            <p className={styles.caption}>
              <span className="t-label-xs muted">
                {fill(t.profile.free, { slot: formatNum(nextSlot) })}
              </span>
              <span className={styles.hint}>
                {photos ? t.profile.freeHint : t.profile.freeHintByHand}
              </span>
            </p>
          </li>
        </ul>
      </div>

      <div className={styles.settings}>
        <LeaderRow
          label={t.profile.recipes}
          value={fill(t.profile.recipesValue, { n: profile.listedCount })}
          href="/recipes"
        />
        <LeaderRow
          label={t.profile.kit}
          value={fill(t.profile.kitValue, { n: toolsOwned(kit) })}
          href="/profile/kit"
        />
        <LeaderRow label={t.profile.units} value={profile.units} />
        <LeaderRow label={t.profile.language} value={profile.lang} />
        <form action={signOut}>
          <button type="submit" className={styles.signOut}>
            {t.profile.signOut}
          </button>
        </form>
      </div>
    </Screen>
  );
}
