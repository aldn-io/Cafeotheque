"use client";

import { useActionState, useLayoutEffect, useRef, useState } from "react";
import { BackLink, PillButton } from "@/components/Buttons";
import { Choice } from "@/components/Choice";
import { ArrowLeftIcon } from "@/components/icons";
import { NumberStepper } from "@/components/NumberStepper";
import { Screen } from "@/components/Screen";
import type { Tasting } from "@/data/types";
import { t, type ErrorKey } from "@/i18n";
import { isFilter, USUAL_TIME } from "@/lib/advice";
import { GRIND_MAX, GRIND_STEP } from "@/lib/dial";
import { directed } from "@/lib/directed";
import { localDay } from "@/lib/journal";
import { COVER_IN } from "@/lib/transitions";
import { saveTasting } from "./actions";
import styles from "./taste.module.css";

type Settings = Pick<Tasting, "grind" | "doseG" | "yieldG" | "timeS">;
type Answers = Pick<Tasting, "taste" | "flow" | "puck" | "moisture"> & {
  verdict: Tasting["verdict"] | null;
};

const NO_ANSWERS: Answers = { verdict: null, taste: null, flow: null, puck: null, moisture: null };

/** The catalogue's answers to a question, in its order. */
function options<T extends string>(labels: Record<T, string>) {
  return (Object.entries(labels) as [T, string][]).map(([value, label]) => ({ value, label }));
}

interface TasteFormProps {
  coffeeId: string;
  coffeeName: string;
  initial: Settings;
  roastedOn: string | null;
}

/**
 * Next keeps the page mounted but hidden once left (Activity), with what was entered. That keeps a
 * cup not noted yet; once noted, the next one starts afresh when the page shows again: its
 * settings are up to date by then. (As the recipe editor does.)
 */
export function TasteForm(props: TasteFormProps) {
  const [noted, setNoted] = useState(0);
  const saved = useRef(false);
  useLayoutEffect(() => {
    if (!saved.current) return;
    saved.current = false;
    setNoted((n) => n + 1);
  }, []);
  return (
    <Fields
      key={noted}
      {...props}
      onSaved={() => {
        saved.current = true;
      }}
    />
  );
}

function Fields({
  coffeeId,
  coffeeName,
  initial,
  roastedOn: knownRoast,
  onSaved,
}: TasteFormProps & { onSaved: () => void }) {
  const [s, setSettings] = useState(initial);
  const [a, setAnswers] = useState(NO_ANSWERS);
  const [note, setNote] = useState("");
  const [roastedOn, setRoastedOn] = useState(knownRoast ?? "");
  const set =
    <K extends keyof Settings>(key: K) =>
    (value: Settings[K]) =>
      setSettings((prev) => ({ ...prev, [key]: value }));
  const answer =
    <K extends keyof Answers>(key: K) =>
    (value: Answers[K]) =>
      setAnswers((prev) => ({ ...prev, [key]: value }));

  const good = a.verdict === "good";
  // Filter coffee has no puck to look at.
  const espresso = !isFilter(s);
  const trouble = a.verdict !== null && !good && espresso;

  // Saved, the action redirects to the cup's advice, which comes up over the page.
  const [error, save, saving] = useActionState(async (): Promise<ErrorKey | null> => {
    const { verdict, taste } = a;
    if (!verdict || (verdict !== "good" && !taste)) return "tastingIncomplete";
    const result = await directed(
      COVER_IN,
      () =>
        saveTasting({
          ...s,
          coffeeId,
          brewedOn: localDay(),
          verdict,
          taste,
          // Only what was on screen: answers to questions since put away do not count.
          flow: trouble ? a.flow : null,
          puck: trouble ? a.puck : null,
          moisture: espresso ? a.moisture : null,
          note,
          roastedOn: roastedOn || null,
        }),
      "saved" as const,
    ).catch((e: unknown) => {
      console.error("[tasting] not saved:", e);
      return { error: "tastingNotSaved" as const };
    });
    if (result !== "saved") return result.error ?? null;
    onSaved();
    return null;
  }, null);

  return (
    <Screen>
      <div className={styles.top}>
        <BackLink href={`/coffee/${coffeeId}`} icon={<ArrowLeftIcon />}>
          {t.tasting.cancel}
        </BackLink>
        <span className="t-label muted">{t.tasting.heading}</span>
      </div>

      <form className={styles.form} action={save}>
        <header>
          <p className={styles.coffee}>{coffeeName}</p>
          <h1 className={`${styles.title} t-display`}>{t.tasting.title}</h1>
        </header>

        <Choice
          size="l"
          legend={t.tasting.verdict}
          options={options(t.tasting.verdicts)}
          value={a.verdict}
          onChange={answer("verdict")}
        />
        <Choice
          legend={t.tasting.taste}
          options={options(t.tasting.tastes)}
          value={a.taste}
          onChange={answer("taste")}
        />

        <div className={styles.grid}>
          {s.grind === null ? (
            <div className={styles.preGround}>
              <span className="t-label-xs muted">{t.common.grind}</span>
              <span className="t-display">{t.common.preGround}</span>
            </div>
          ) : (
            <NumberStepper
              label={t.common.grind}
              value={s.grind}
              onChange={set("grind")}
              step={GRIND_STEP}
              min={0}
              max={GRIND_MAX}
            />
          )}
          <NumberStepper
            label={t.common.dose}
            unit={t.units.g}
            value={s.doseG}
            onChange={set("doseG")}
            min={1}
            max={100}
          />
          <NumberStepper
            label={t.common.yield}
            unit={t.units.g}
            value={s.yieldG}
            onChange={set("yieldG")}
            start={s.doseG * 2}
            precision={0.1}
            min={1}
            max={2000}
          />
          <NumberStepper
            label={t.common.time}
            unit={t.units.s}
            value={s.timeS}
            onChange={set("timeS")}
            start={USUAL_TIME}
            min={1}
            max={3600}
          />
        </div>

        {trouble && (
          <>
            <Choice
              optional
              legend={t.tasting.flow}
              options={options(t.tasting.flows)}
              value={a.flow}
              onChange={answer("flow")}
            />
            <Choice
              optional
              legend={t.tasting.puck}
              options={options(t.tasting.pucks)}
              value={a.puck}
              onChange={answer("puck")}
            />
          </>
        )}
        {a.verdict !== null && espresso && (
          <Choice
            optional
            pairs
            legend={t.tasting.moisture}
            hint={good ? t.tasting.moistureGood : t.tasting.moistureHint}
            options={options(t.tasting.moistures)}
            value={a.moisture}
            onChange={answer("moisture")}
          />
        )}

        <label className={styles.field}>
          <span className={styles.label}>{t.tasting.note}</span>
          <textarea
            rows={2}
            maxLength={400}
            placeholder={t.tasting.notePlaceholder}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <label className={styles.field}>
          <span className={styles.label}>{t.tasting.roastedOn}</span>
          <span className={styles.hint}>{t.tasting.roastedHint}</span>
          <input type="date" value={roastedOn} onChange={(e) => setRoastedOn(e.target.value)} />
        </label>

        <div className={styles.actions}>
          {error && (
            <p className={styles.error} role="alert">
              {t.errors[error]}
            </p>
          )}
          <PillButton variant="ink" type="submit" disabled={saving}>
            {saving ? t.tasting.saving : good ? t.tasting.store : t.tasting.see}
          </PillButton>
        </div>
      </form>
    </Screen>
  );
}
