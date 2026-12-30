"use client";

import { useRouter } from "next/navigation";
import {
  startTransition,
  useEffect,
  useOptimistic,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { setGrind } from "@/app/actions";
import { saveKit } from "@/app/profile/kit/actions";
import { StatusDot } from "@/components/Bits";
import { BackLink, PillButton } from "@/components/Buttons";
import { ArrowLeftIcon } from "@/components/icons";
import { Screen } from "@/components/Screen";
import type { Kit } from "@/data/types";
import { fill, t, type ErrorKey } from "@/i18n";
import { advise, gearOf, type AdviceContext, type KitQuestion } from "@/lib/advice";
import { settle } from "@/lib/capture/settle";
import { formatGrind } from "@/lib/format";
import { adviceWords } from "@/lib/journal";
import { KIT_ANSWERS } from "@/lib/kit-answers";
import { COVER_OUT } from "@/lib/transitions";
import styles from "./tasting.module.css";

/** The answer that puts an advice about my gear right: « J'en ai un », « Mon panier est… ». */
const SETTLES = {
  wdt: { wdt: true },
  leveler: { leveler: true },
  puckScreen: { puckScreen: true },
  basketWall: { basketWall: "single" },
} satisfies Partial<Record<KitQuestion, Partial<Kit>>>;

/**
 * What to change for the next cup. When the answer hangs on something the app does not know of my
 * gear (a WDT, the basket), or that may have changed since it was told to, it asks that first; the
 * advice follows at once. Only for the
 * coffee's last cup: an older one just shows what it said.
 */
export function Advice({
  context,
  coffeeName,
  latest,
  dialGrind,
  children,
}: {
  context: AdviceContext;
  coffeeName: string;
  latest: boolean;
  dialGrind: number | null;
  children: ReactNode;
}) {
  const [kit, answer] = useOptimistic(context.kit, (known, given: Partial<Kit>) => ({
    ...known,
    ...given,
  }));
  const [skipped, setSkipped] = useState<KitQuestion[]>([]);
  const [error, setError] = useState<ErrorKey>();
  const [setting, startSetting] = useTransition();
  const router = useRouter();
  const cup = context.now;
  const journal = `/coffee/${cup.coffeeId}`;

  const advice = advise({ ...context, kit });
  const question = latest ? advice.asks.find((q) => !skipped.includes(q)) : undefined;
  const says = adviceWords(advice, cup);
  const gear = gearOf(advice);
  const tool = gear && gear in SETTLES ? (gear as keyof typeof SETTLES) : null;

  // The dial's next setting: the one advised, or a good cup's own when it was made off the dial.
  const grind = advice.change?.field === "grind" ? advice.change.to : null;
  const target = advice.id === "keep" ? cup.grind : grind;
  const settable = latest && target !== null && dialGrind !== null;
  const toSet = settable && target !== dialGrind ? target : null;

  // Answered, the question gives way to the next one or the advice: focus follows.
  const title = useRef<HTMLHeadingElement>(null);
  const shown = question ?? advice.id;
  const last = useRef(shown);
  useEffect(() => {
    if (last.current === shown) return;
    last.current = shown;
    title.current?.focus();
  }, [shown]);

  const skip = (asked: KitQuestion) => setSkipped((s) => [...s, asked]);
  const give = (given: Partial<Kit>) =>
    startTransition(async () => {
      answer(given);
      const result = await settle(saveKit(given), { error: "kitNotSaved" as const });
      startTransition(() => setError(result.error));
    });

  const setDial = (to: number) =>
    startSetting(async () => {
      const result = await settle(setGrind(cup.coffeeId, to), { error: "grindNotSaved" as const });
      if (result.error) startTransition(() => setError(result.error));
      else router.push(journal, { transitionTypes: COVER_OUT });
    });

  return (
    <Screen tone="ink">
      <div className={styles.top}>
        <BackLink href={journal} icon={<ArrowLeftIcon />} transitionTypes={COVER_OUT}>
          {t.advice.back}
        </BackLink>
        <span className={styles.coffee}>{coffeeName}</span>
      </div>

      {question ? (
        <div className={styles.body}>
          <p className={`${styles.kicker} t-label`}>{t.advice.question}</p>
          <h1 ref={title} tabIndex={-1} className={`${styles.title} t-display`}>
            {
              (kit[question] === null ? t.kit.asks : { ...t.kit.asks, ...t.kit.asksAgain })[
                question
              ]
            }
          </h1>
          <p className={styles.why}>{t.kit.hints[question]}</p>
          <div className={styles.answers}>
            {KIT_ANSWERS[question].map(({ label, value }) => (
              <PillButton
                key={label}
                variant="outline"
                size="m"
                block={false}
                onClick={() => {
                  skip(question); // the same answer as before is one too
                  give({ [question]: value });
                }}
              >
                {label}
              </PillButton>
            ))}
          </div>
          <button type="button" className={styles.quiet} onClick={() => skip(question)}>
            {t.advice.dontKnow}
          </button>
        </div>
      ) : (
        <div className={styles.body}>
          <p className={`${styles.kicker} t-label`}>
            {[t.advice.kicker, advice.trend && t.advice.trends[advice.trend]]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <h1 ref={title} tabIndex={-1} className={`${styles.title} t-display`}>
            {says.title}
          </h1>
          {says.change && advice.change && (
            <p className={styles.change}>
              <span className={`${styles.kicker} t-label-s`}>{t.common[advice.change.field]}</span>
              <span className={`${styles.figure} t-display`} aria-hidden="true">
                {says.change}
              </span>
              <span className="visually-hidden">{says.line}</span>
            </p>
          )}
          <p className={styles.why}>{says.why}</p>
          {says.how && <p className={styles.why}>{says.how}</p>}
          {says.also && <p className={styles.why}>{says.also}</p>}
          {advice.hints.map((h) => (
            <p key={h} className={styles.hint}>
              {t.advice.hints[h]}
            </p>
          ))}
          {advice.id !== "keep" && advice.id !== "enough" && latest && (
            <p className={styles.why}>{t.advice.again}</p>
          )}
          {latest && tool && (
            <button type="button" className={styles.quiet} onClick={() => give(SETTLES[tool])}>
              {t.advice.owned[tool]}
            </button>
          )}
        </div>
      )}

      {!question && children}

      {!question && (
        <div className={styles.actions}>
          {error && (
            <p className={styles.error} role="alert">
              {t.errors[error]}
            </p>
          )}
          {toSet !== null ? (
            <>
              <PillButton variant="accent" disabled={setting} onClick={() => setDial(toSet)}>
                {setting ? t.advice.setting : fill(t.advice.set, { grind: formatGrind(toSet) })}
              </PillButton>
              <PillButton
                variant="outline"
                size="m"
                href={journal}
                transitionTypes={COVER_OUT}
                prefetch
              >
                {t.advice.keepMine}
              </PillButton>
            </>
          ) : (
            <>
              {settable && (
                <StatusDot className={styles.isSet}>
                  {fill(t.advice.isSet, { grind: formatGrind(target) })}
                </StatusDot>
              )}
              <PillButton variant="accent" href={journal} transitionTypes={COVER_OUT} prefetch>
                {t.advice.ok}
              </PillButton>
            </>
          )}
        </div>
      )}
    </Screen>
  );
}
