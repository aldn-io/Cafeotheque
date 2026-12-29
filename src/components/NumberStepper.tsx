"use client";

import { useRef, useState, type CSSProperties } from "react";
import { fill, LANGUAGE_TAG, t } from "@/i18n";
import { parseNumber } from "@/lib/format";
import styles from "./NumberStepper.module.css";

const format = new Intl.NumberFormat(LANGUAGE_TAG, {
  maximumFractionDigits: 1,
  useGrouping: false,
});

/** Always a number, or with `start` one that may not be known (null): then a button says so. */
type Value =
  | { value: number; onChange: (value: number) => void; start?: undefined }
  | {
      value: number | null;
      onChange: (value: number | null) => void;
      /** Where to start from when it was not known. */
      start: number;
    };

/** − value +, and the value can be typed. Controlled; always within min and max. */
export function NumberStepper({
  label,
  unit,
  value,
  onChange,
  start,
  step = 1,
  precision = step,
  min,
  max,
}: Value & {
  label: string;
  unit?: string;
  step?: number;
  /** What a typed value is rounded to. */
  precision?: number;
  min: number;
  max: number;
}) {
  // What is being typed, until the field is left: "18," is on its way to "18,5".
  const [typed, setTyped] = useState<string | null>(null);
  // The value before « Je ne sais pas », back when it is tapped again.
  const known = useRef<number | null>(null);
  const lower = label.toLocaleLowerCase(LANGUAGE_TAG);
  const set = (n: number) =>
    onChange(
      Math.min(max, Math.max(min, Math.round(Math.round(n / precision) * precision * 10) / 10)),
    );

  function row(current: number) {
    const shown = typed ?? format.format(current);
    const chars = Math.max(1, shown.length);
    return (
      <div
        className={styles.row}
        // Figures are 0.6 em wide: the size at which value and unit fit between − and +.
        style={
          {
            "--ems": (chars * 0.6 + (unit ? 0.2 + unit.length * 0.6 : 0)).toFixed(1),
          } as CSSProperties
        }
      >
        <button
          type="button"
          aria-label={fill(t.edit.decrease, { field: lower })}
          onClick={() => set(current - step)}
        >
          −
        </button>
        <label className={`${styles.value} t-figure`}>
          <input
            type="text"
            inputMode={precision < 1 ? "decimal" : "numeric"}
            enterKeyHint="done"
            autoComplete="off"
            aria-label={lower}
            value={shown}
            // And a pixel for the caret, which Safari counts in.
            style={{ width: `calc(${chars}ch + 1px)` }}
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
          onClick={() => set(current + step)}
        >
          +
        </button>
      </div>
    );
  }

  return (
    <div className={styles.stepper} role="group" aria-label={lower}>
      <span className="t-label-xs muted">{label}</span>
      {value === null ? (
        <span className={`${styles.none} t-figure muted`} aria-hidden="true">
          {t.common.none}
        </span>
      ) : (
        row(value)
      )}
      {start !== undefined && (
        <button
          type="button"
          className={`${styles.unknown} t-label-xs`}
          aria-pressed={value === null}
          onClick={() => {
            if (value === null) return onChange(known.current ?? start);
            known.current = value;
            onChange(null);
          }}
        >
          {t.tasting.unknown}
        </button>
      )}
    </div>
  );
}
