import { useId } from "react";
import styles from "./Choice.module.css";

/**
 * One question, one tap: the answers as pills (radio buttons: arrows move between them).
 * Controlled. `optional`: tapping the chosen answer again takes it back.
 */
export function Choice<T extends string | number>({
  legend,
  hint,
  options,
  value,
  onChange,
  optional,
  size = "m",
  pairs,
}: {
  legend: string;
  hint?: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T | null) => void;
  optional?: boolean;
  size?: "m" | "l";
  /** Two by two: four answers too long for one line. */
  pairs?: boolean;
}) {
  // Its own radio name: hidden screens stay mounted (Activity), and two sets sharing a name would
  // uncheck each other.
  const name = useId();
  return (
    <fieldset
      className={styles.choice}
      data-size={size}
      data-pairs={pairs || undefined}
      aria-describedby={hint && `${name}-hint`}
    >
      <legend className={styles.legend}>{legend}</legend>
      {hint && (
        <p id={`${name}-hint`} className={styles.hint}>
          {hint}
        </p>
      )}
      <div className={styles.options}>
        {options.map((o) => (
          <label key={o.value} className={`${styles.option} t-label-s`}>
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={o.value === value}
              onChange={() => onChange(o.value)}
              onClick={() => optional && o.value === value && onChange(null)}
              className={styles.input}
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
