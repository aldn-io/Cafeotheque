"use client";

import { startTransition, useOptimistic, useState } from "react";
import { Choice } from "@/components/Choice";
import type { Kit } from "@/data/types";
import { fill, t, type ErrorKey } from "@/i18n";
import type { KitQuestion } from "@/lib/advice";
import { settle } from "@/lib/capture/settle";
import { formatQuantity, parseNumber } from "@/lib/format";
import { BASKET_G } from "@/lib/kit";
import { KIT_ANSWERS } from "@/lib/kit-answers";
import { saveKit } from "./actions";
import styles from "./kit.module.css";

/** Each answer is kept as it is given; tapped again, it is taken back. */
export function KitForm({ kit: saved, machineMm }: { kit: Kit; machineMm: number | null }) {
  const [kit, change] = useOptimistic(saved, (known, given: Partial<Kit>) => ({
    ...known,
    ...given,
  }));
  const [newScreen, setNewScreen] = useState(false);
  const [error, setError] = useState<ErrorKey>();

  const save = (given: Partial<Kit>) =>
    startTransition(async () => {
      change(given);
      const result = await settle(saveKit(given), { error: "kitNotSaved" as const });
      startTransition(() => setError(result.error));
    });

  const ask = (question: KitQuestion, hint: string = t.kit.hints[question]) => {
    const answers = KIT_ANSWERS[question];
    const at = answers.findIndex((a) => a.value === kit[question]);
    return (
      <Choice
        optional
        legend={t.kit.names[question]}
        hint={hint}
        options={answers.map((a, i) => ({ value: i, label: a.label }))}
        value={at === -1 ? null : at}
        onChange={(i) => {
          const value = i === null ? null : answers[i].value;
          if (question === "puckScreen") setNewScreen(value === true);
          save({ [question]: value });
        }}
      />
    );
  };

  return (
    <div className={styles.form}>
      <section className={styles.group} aria-labelledby="tools">
        <h2 id="tools" className="t-label muted">
          {t.kit.tools}
        </h2>
        {ask("wdt")}
        {ask("leveler")}
        {ask("puckScreen")}
        {newScreen && (
          <p className={styles.notice} role="status">
            {t.kit.newScreen}
          </p>
        )}
      </section>

      <section className={styles.group} aria-labelledby="basket">
        <h2 id="basket" className="t-label muted">
          {t.kit.basket}
        </h2>
        {ask(
          "basketMm",
          kit.basketMm === null && machineMm !== null
            ? fill(t.kit.fromMachine, { mm: machineMm })
            : undefined,
        )}
        {ask("basketSize")}
        <BasketDose
          key={kit.basketG}
          value={kit.basketG}
          onChange={(basketG) => save({ basketG })}
        />
        {ask("basketWall")}
      </section>

      {error && (
        <p className={styles.error} role="alert">
          {t.errors[error]}
        </p>
      )}
    </div>
  );
}

/** The dose the basket is made for: typed, kept when the field is left; emptied, not known. */
function BasketDose({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  const initial = value === null ? "" : formatQuantity(value);
  const [typed, setTyped] = useState(initial);

  function keep() {
    const n = parseNumber(typed);
    if (n === null && typed.trim() !== "") return setTyped(initial);
    const g = n && Math.round(Math.min(BASKET_G.max, Math.max(BASKET_G.min, n)) * 10) / 10;
    if (g !== value) onChange(g);
    setTyped(g ? formatQuantity(g) : "");
  }

  return (
    <label className={styles.dose}>
      <span className={styles.label}>{t.kit.names.basketG}</span>
      <span className={styles.hint}>{t.kit.hints.basketG}</span>
      <span className={styles.input}>
        <input
          type="text"
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          maxLength={5}
          placeholder={t.common.none}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onBlur={keep}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
        <span aria-hidden="true">{t.units.g}</span>
      </span>
    </label>
  );
}
