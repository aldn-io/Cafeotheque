"use client";

import { useState } from "react";
import { fill, LANGUAGE_TAG, t } from "@/i18n";
import { parseNumber } from "@/lib/format";
import styles from "./NumberStepper.module.css";

const format = new Intl.NumberFormat(LANGUAGE_TAG, {
  maximumFractionDigits: 1,
  useGrouping: false,
});

/** − value +, and the value can be typed. Controlled; always within min and max. */
export function NumberStepper({
  label,
  unit,
  value,
  onChange,
  step = 1,
  precision = step,
  min,
  max,
}: {
  label: string;
  unit?: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  /** What a typed value is rounded to. */
  precision?: number;
  min: number;
  max: number;
}) {
  // What is being typed, until the field is left: "18," is on its way to "18,5".
  const [typed, setTyped] = useState<string | null>(null);
  const shown = typed ?? format.format(value);
  const lower = label.toLocaleLowerCase(LANGUAGE_TAG);
  const set = (n: number) =>
    onChange(
      Math.min(max, Math.max(min, Math.round(Math.round(n / precision) * precision * 10) / 10)),
    );

  return (
    <div className={styles.stepper} role="group" aria-label={lower}>
      <span className="t-label-xs muted">{label}</span>
      <div className={styles.row}>
        <button
          type="button"
          aria-label={fill(t.edit.decrease, { field: lower })}
          onClick={() => set(value - step)}
        >
          −
        </button>
        <label className={`${styles.value} t-figure`}>
          <input
            type="text"
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            aria-label={lower}
            value={shown}
            style={{ width: `${Math.max(1, shown.length)}ch` }}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => {
              setTyped(e.target.value);
              const n = parseNumber(e.target.value);
              if (n !== null) set(n);
            }}
            onBlur={() => setTyped(null)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault(); // not the form: the value is done, not the cup
              e.currentTarget.blur();
            }}
          />
          {unit && <span aria-hidden="true">{unit}</span>}
        </label>
        <button
          type="button"
          aria-label={fill(t.edit.increase, { field: lower })}
          onClick={() => set(value + step)}
        >
          +
        </button>
      </div>
    </div>
  );
}
