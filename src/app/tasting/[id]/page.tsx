import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Screen } from "@/components/Screen";
import { getAdviceContext } from "@/data/advice";
import { getJournal, getTasting } from "@/data/repo";
import type { Tasting } from "@/data/types";
import { t } from "@/i18n";
import { requireProfile } from "@/lib/auth";
import { formatDay } from "@/lib/format";
import { cupSettings } from "@/lib/journal";
import { Advice } from "./Advice";
import { DeleteTasting } from "./DeleteTasting";
import styles from "./tasting.module.css";

export const metadata: Metadata = { title: t.titles.advice };

/** A cup I noted, and what it says to change for the next one. */
export default function TastingPage({ params }: PageProps<"/tasting/[id]">) {
  return (
    <Suspense fallback={<Screen tone="ink" />}>
      <CupAdvice params={params} />
    </Suspense>
  );
}

async function CupAdvice({ params }: { params: PageProps<"/tasting/[id]">["params"] }) {
  await requireProfile();
  const detail = await getTasting((await params).id);
  if (!detail) notFound();
  const { tasting, earlier, latest } = detail;
  const journal = await getJournal(tasting.coffeeId);
  if (!journal) notFound();
  const { coffee, entry } = journal;

  return (
    <Advice
      context={await getAdviceContext(tasting, earlier, entry.roastedOn)}
      coffeeName={coffee.name}
      latest={latest}
      dialGrind={entry.grind}
    >
      <Cup cup={tasting} />
    </Advice>
  );
}

/** The cup itself, as a ticket. */
function Cup({ cup: c }: { cup: Tasting }) {
  const seen = [
    c.taste && t.tasting.tastes[c.taste],
    c.flow && t.tasting.flows[c.flow],
    c.puck && t.tasting.pucks[c.puck],
    c.moisture && t.tasting.moistures[c.moisture],
  ].filter(Boolean);
  return (
    <section className={styles.ticket} aria-label={t.advice.thisCup}>
      <p className={`${styles.ticketTop} t-label-xs muted`}>
        <span>{t.advice.thisCup}</span>
        <span>{formatDay(c.brewedOn)}</span>
      </p>
      <p className={`${styles.verdict} t-display`}>{t.tasting.verdictWords[c.verdict]}</p>
      <p className={styles.meta}>{cupSettings(c)}</p>
      {seen.length > 0 && <p className={`${styles.seen} t-label-xs muted`}>{seen.join(" · ")}</p>}
      {c.note && <p className={styles.note}>{c.note}</p>}
      <DeleteTasting id={c.id} />
    </section>
  );
}
