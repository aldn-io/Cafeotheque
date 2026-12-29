"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type UIEvent } from "react";
import { Tag } from "@/components/Bits";
import { PillButton } from "@/components/Buttons";
import { Cup } from "@/components/cup/Cup";
import { CloseIcon, PencilIcon } from "@/components/icons";
import { Marks } from "@/components/Rating";
import { Screen } from "@/components/Screen";
import type { RecipeStep } from "@/data/types";
import { cupStates } from "@/lib/cup";
import { formatNum } from "@/lib/format";
import { BACK, FORWARD } from "@/lib/transitions";
import { finishRecipe } from "./actions";
import styles from "./guided.module.css";
import { fill, t } from "@/i18n";

/** Height of one step (and of the ink slot) as laid out: 261 px on the mockup, less on short screens. */
function rowHeight(list: HTMLElement): number {
  return list.querySelector("li")?.offsetHeight || 261;
}
/** JS snap fallback: settle on the nearest step this long after scrolling stops. */
const SNAP_DELAY = 140;

function StepContent({ step, index }: { step: RecipeStep; index: number }) {
  return (
    <>
      <div className={styles.meta}>
        <span className={`${styles.metaText} t-label`}>
          {formatNum(index + 1)} · {step.meta}
        </span>
        {step.extra && <Tag />}
      </div>
      <p className={`${styles.label} t-display`}>{step.label}</p>
      {step.note && <p className={styles.note}>{step.note}</p>}
    </>
  );
}

export function Guided({
  recipeId,
  heading,
  steps,
  mine,
  rating,
}: {
  recipeId: string;
  heading: string;
  steps: RecipeStep[];
  mine: boolean;
  /** Someone else's published recipe: rated at the end (my earlier rating, if any). */
  rating?: { initial: number | null };
}) {
  const [current, setCurrent] = useState(0);
  const [stars, setStars] = useState(rating?.initial ?? null);
  // Leaving (✕, « Terminer », the pencil): the cup holds still while the next screen slides in.
  // Reset when the screen is hidden, as Next keeps it mounted for the next visit.
  const [leaving, setLeaving] = useState(false);
  const router = useRouter();
  const mirrorRef = useRef<HTMLDivElement>(null);
  const snapTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cups = useMemo(() => cupStates(steps), [steps]);
  const cup = cups[current];

  useEffect(
    () => () => {
      clearTimeout(snapTimer.current);
      setLeaving(false);
    },
    [],
  );

  function onScroll(e: UIEvent<HTMLDivElement>) {
    const el = e.currentTarget;
    const top = el.scrollTop;
    const ROW = rowHeight(el);
    // Two-tone text: the light copy inside the slot moves with the list.
    if (mirrorRef.current) mirrorRef.current.style.transform = `translateY(${-top}px)`;
    const i = Math.max(0, Math.min(steps.length - 1, Math.round(top / ROW)));
    if (i !== current) setCurrent(i);

    // Fallback for browsers that leave the list between two steps.
    clearTimeout(snapTimer.current);
    snapTimer.current = setTimeout(() => {
      const at = el.scrollTop;
      if (at > (steps.length - 1) * ROW) return; // past the last step: the end button
      const goal = Math.round(at / ROW) * ROW;
      if (Math.abs(goal - at) > 1) {
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        el.scrollTo({ top: goal, behavior: reduce ? "auto" : "smooth" });
      }
    }, SNAP_DELAY);
  }

  /**
   * « Terminer »: back to the recipes at once, the brew (with the rating chosen here)
   * saved behind it. The action is sent first and the navigation overtakes it: Next then
   * refreshes the list with the new counts. (Sent after, it would hold the navigation until it
   * answers.)
   */
  function finish() {
    setLeaving(true);
    finishRecipe(recipeId, rating ? stars : null).then(
      (res) => res.error && console.error("[play] brew not saved:", res.error),
      (e) => console.error("[play] brew not saved:", e),
    );
    router.push("/recipes", { transitionTypes: BACK });
  }

  const slot = (
    <div className={styles.slot} aria-hidden="true">
      <div ref={mirrorRef} className={styles.mirror}>
        {steps.map((s, k) => (
          <div key={s.id} className={styles.step}>
            <StepContent step={s} index={k} />
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <Screen fit="fixed">
      <Cup state={cup} className={styles.cup} paused={leaving} />
      <svg
        aria-hidden="true"
        width="80"
        height="44"
        viewBox="0 0 100 50"
        fill="none"
        stroke="#fff"
        strokeWidth="7"
        strokeLinecap="round"
        className={styles.steam}
        style={{ opacity: cup.steam }}
      >
        <path className={styles.rise} d="M25 46c-8-9 8-15 0-24s5-12 0-16" />
        <path className={`${styles.rise} ${styles.d2}`} d="M50 42c-8-9 8-15 0-24s5-12 0-16" />
        <path className={`${styles.rise} ${styles.d3}`} d="M75 46c-8-9 8-15 0-24s5-12 0-16" />
      </svg>

      <div className={styles.top}>
        <Link
          href="/recipes"
          transitionTypes={BACK}
          prefetch
          onClick={() => setLeaving(true)}
          aria-label={t.play.quit}
          className={styles.icon}
        >
          <CloseIcon />
        </Link>
        <h1 className="t-label muted">{heading}</h1>
        <div className={styles.tools}>
          <p className={`${styles.pos} t-label`}>
            <span aria-hidden="true">
              {fill(t.play.position, { current: current + 1, total: steps.length })}
            </span>
            <span className="visually-hidden" aria-live="polite">
              {fill(t.play.positionSpoken, { current: current + 1, total: steps.length })}
            </span>
          </p>
          {/* Mine: changing it. Someone else's: writing my own, starting from it. */}
          <Link
            href={`/recipe/${recipeId}/edit`}
            transitionTypes={FORWARD}
            prefetch
            onClick={() => setLeaving(true)}
            aria-label={mine ? t.recipe.edit : t.recipe.write}
            className={styles.icon}
          >
            <PencilIcon />
          </Link>
        </div>
      </div>

      <div className={styles.steps} onScroll={onScroll} tabIndex={0} aria-label={t.play.list}>
        <ol className={styles.list}>
          {steps.map((s, k) => (
            <li
              key={s.id}
              className={styles.step}
              aria-current={k === current ? "step" : undefined}
            >
              <StepContent step={s} index={k} />
            </li>
          ))}
        </ol>
        <div className={styles.end}>
          {rating && (
            <Marks
              legend={stars === null ? t.rating.rate : t.rating.yours}
              value={stars}
              onChange={setStars}
              disabled={leaving}
            />
          )}
          <PillButton variant="outline" size="m" block={false} onClick={finish} disabled={leaving}>
            {t.play.finish}
          </PillButton>
        </div>
      </div>

      {slot}
    </Screen>
  );
}
