import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { OriginLine, TwoLines } from "@/components/Bits";
import { BackLink, PillButton } from "@/components/Buttons";
import { ArrowLeftIcon, ArrowRightIcon, PencilIcon } from "@/components/icons";
import { Screen } from "@/components/Screen";
import { Shared } from "@/components/Transitions";
import { before, getAdviceContext } from "@/data/advice";
import { getJournal, getRecentTastings } from "@/data/repo";
import type { Tasting } from "@/data/types";
import { fill, t } from "@/i18n";
import { advise } from "@/lib/advice";
import { requireProfile } from "@/lib/auth";
import { fitVar } from "@/lib/fit";
import { formatDay, formatGrind, formatNum } from "@/lib/format";
import { adviceWords, cupSettings } from "@/lib/journal";
import { COVER_IN, FORWARD, RISE, shared } from "@/lib/transitions";
import { CoffeeStars } from "./CoffeeStars";
import { RemoveCoffee } from "./RemoveCoffee";
import styles from "./coffee.module.css";

export const metadata: Metadata = { title: t.titles.coffee };

/**
 * A coffee's journal (not in the mockup): the dial says which grind for which coffee; here, what I
 * think of it, the cups I noted and what to change for the next one. Mine only.
 */
export default function CoffeePage({ params }: PageProps<"/coffee/[id]">) {
  return (
    <Suspense fallback={<Screen />}>
      <CoffeeJournal params={params} />
    </Suspense>
  );
}

async function CoffeeJournal({ params }: { params: PageProps<"/coffee/[id]">["params"] }) {
  await requireProfile();
  const [journal, recent] = await Promise.all([
    params.then(({ id }) => getJournal(id)),
    getRecentTastings(),
  ]);
  if (!journal) notFound();
  const { coffee, entry, tastings } = journal;

  return (
    <Screen>
      {/* The dial's top row and coffee block, at the same heights: from the dial, they hold still
          and only what differs changes (the brand becomes the way back, the dial goes). */}
      <Shared name={shared.masthead} hold>
        <div className={styles.top}>
          <BackLink href="/" icon={<ArrowLeftIcon />} transitionTypes={RISE}>
            {t.journal.back}
          </BackLink>
          <span className="t-label muted">
            {entry.grind === null
              ? t.common.preGroundLabel
              : fill(t.journal.grind, { grind: formatGrind(entry.grind) })}
          </span>
        </div>
      </Shared>

      <header className={styles.info}>
        <Shared name={shared.coffee(coffee.id)} hold>
          <div>
            <OriginLine coffee={coffee} num={formatNum(entry.num)} />
            <h1 className={`${styles.region} t-display`} style={fitVar(coffee.name)}>
              <TwoLines>{coffee.name}</TwoLines>
            </h1>
            <p className={styles.roaster}>
              {fill(t.dial.roasterRoast, {
                roaster: coffee.roaster || t.common.roasterPlaceholder,
                roast: t.roast[coffee.roast],
              })}
            </p>
          </div>
        </Shared>
      </header>
      {/* Where the dial's « Le carnet » link was. */}
      <p className={`${styles.kicker} t-label muted`}>{t.journal.kicker}</p>

      <CoffeeStars coffeeId={coffee.id} stars={entry.stars} />

      {tastings.length === 0 ? (
        <p className={styles.empty}>{t.journal.empty}</p>
      ) : (
        <>
          <Latest
            cup={tastings[0]}
            earlier={before(tastings[0], recent, tastings)}
            roastedOn={entry.roastedOn}
          />
          <section className={styles.section} aria-label={t.journal.list}>
            <ol className={styles.list}>
              {tastings.map((c) => (
                <li key={c.id}>
                  <Cup cup={c} />
                </li>
              ))}
            </ol>
          </section>
        </>
      )}

      <div className={styles.remove}>
        <RemoveCoffee coffeeId={coffee.id} coffeeName={coffee.name} />
      </div>

      <div className={styles.actions}>
        <PillButton
          variant="ink"
          href={`/coffee/${coffee.id}/taste`}
          transitionTypes={FORWARD}
          prefetch
          icon={<PencilIcon />}
        >
          {t.journal.write}
        </PillButton>
      </div>
    </Screen>
  );
}

/** The last cup's advice, as a ticket: what to try, or the setting to keep. */
async function Latest({
  cup,
  earlier,
  roastedOn,
}: {
  cup: Tasting;
  earlier: Tasting[];
  roastedOn: string | null;
}) {
  const advice = advise(await getAdviceContext(cup, earlier, roastedOn));
  const { title, line } = adviceWords(advice, cup);
  return (
    <Link href={`/tasting/${cup.id}`} transitionTypes={COVER_IN} prefetch className={styles.ticket}>
      <span className="t-label-xs muted">
        {advice.id === "keep" ? t.journal.settled : t.journal.toTry}
      </span>
      <span className={`${styles.ticketTitle} t-display`}>{title}</span>
      <span className={styles.meta}>{line ?? cupSettings(cup)}</span>
      <ArrowRightIcon className={styles.arrow} />
    </Link>
  );
}

function Cup({ cup: c }: { cup: Tasting }) {
  return (
    <Link href={`/tasting/${c.id}`} transitionTypes={COVER_IN} className={styles.row}>
      <span className={styles.verdict}>
        <span className={`${styles.name} t-display`}>{t.tasting.verdictWords[c.verdict]}</span>
        <span className="t-label-xs muted">
          {[c.taste && t.tasting.tastes[c.taste], formatDay(c.brewedOn)]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
      <span className={styles.meta}>{cupSettings(c)}</span>
      {c.note && <span className={styles.note}>{c.note}</span>}
    </Link>
  );
}
