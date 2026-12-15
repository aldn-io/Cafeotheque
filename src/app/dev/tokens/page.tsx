import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { icons } from "@/components/icons";
import { fill, t } from "@/i18n";
import { formatDuration, formatRatio, grams } from "@/lib/format";
import styles from "./tokens.module.css";

export const metadata: Metadata = { title: t.titles.tokens };

const colours = [
  { name: "paper", hex: "#E9E3D8", use: "Screen background" },
  { name: "paper-raised", hex: "#F6F1E8", use: "Tickets, labels, nav pill" },
  { name: "ink", hex: "#191512", use: "Text, dial, printer slot" },
  { name: "ink-raised", hex: "#2A2520", use: "Viewfinder on ink" },
  { name: "muted", hex: "#6A6057", use: "Secondary text on paper" },
  { name: "ink-soft", hex: "#4A423B", use: "Notes on paper" },
  { name: "on-ink-muted", hex: "#A99E91", use: "Labels on ink" },
  { name: "on-ink-soft", hex: "#C9BFB2", use: "Step captions on ink" },
  { name: "on-ink-note", hex: "#D9D0C3", use: "Notes on ink" },
  { name: "rule", hex: "#CFC7BA", use: "Rules" },
  { name: "accent", hex: "#F2542D", use: "Buttons, pointer, EXTRA tag" },
  { name: "danger-text", hex: "#B23A17", use: "Sign out" },
  { name: "coffee", hex: "#3E1E0C", use: "Coffee" },
  { name: "crema", hex: "#C98848", use: "Crema" },
  { name: "chocolate", hex: "#3B2314", use: "Chocolate" },
  { name: "glaze", hex: "#E8492A", use: "Cup glaze" },
];

const serifSizes = [104, 84, 80, 60, 52, 38, 21, 19];

export default function TokensPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main className={styles.page}>
      <p className={styles.label}>{t.common.brand} · TOKENS</p>

      <section aria-labelledby="t-type" className={styles.section}>
        <h2 id="t-type" className={styles.label}>
          INSTRUMENT SERIF, ITALIC
        </h2>
        {serifSizes.map((size) => (
          <p
            key={size}
            className={styles.serif}
            style={{ fontSize: size }}
            data-testid={`serif-${size}`}
          >
            Guji <span className={styles.sizeTag}>{size}</span>
          </p>
        ))}
      </section>

      <section aria-labelledby="t-mono" className={styles.section}>
        <h2 id="t-mono" className={styles.label}>
          JETBRAINS MONO
        </h2>
        <div className={styles.figures}>
          <div>
            <div className={styles.figure}>{grams(18)}</div>
            <div className={styles.label}>{t.common.dose}</div>
          </div>
          <div>
            <div className={styles.figure}>{grams(36)}</div>
            <div className={styles.label}>{t.common.yield}</div>
          </div>
          <div>
            <div className={styles.figure}>{formatDuration(28)}</div>
            <div className={styles.label}>{t.common.time}</div>
          </div>
        </div>
        <p className={styles.label}>
          KENYA · {fill(t.common.number, { num: "01" })} ·{" "}
          {fill(t.common.ratio, { ratio: formatRatio(18, 36) })}
        </p>
      </section>

      <section aria-labelledby="t-inter" className={styles.section}>
        <h2 id="t-inter" className={styles.label}>
          INTER
        </h2>
        <p className={styles.body16}>{fill(t.steps.grind, { dose: 18, grind: 14 })} (16 px)</p>
        <p className={styles.body15}>{t.steps.shot} (15 px)</p>
        <p className={styles.body14}>
          {fill(t.dial.roasterRoast, {
            roaster: t.common.roasterPlaceholder,
            roast: t.roast.light,
          })}{" "}
          (14 px, muted)
        </p>
      </section>

      <section aria-labelledby="t-buttons" className={styles.section}>
        <h2 id="t-buttons" className={styles.label}>
          BUTTONS
        </h2>
        <button type="button" className={`${styles.button} ${styles.accent}`}>
          <icons.PlusIcon /> {t.addCoffee.store}
        </button>
        <div className={styles.row}>
          <button type="button" className={`${styles.button} ${styles.ink}`}>
            <icons.TimerIcon /> {t.recipe.play}
          </button>
          <button type="button" className={styles.round} aria-label={t.recipe.write}>
            <icons.PencilIcon />
          </button>
        </div>
        <div className={styles.row}>
          <span className={styles.tag}>{t.common.extra}</span>
          <span className={styles.chipInk}>{fill(t.edit.for, { coffee: "GUJI" })}</span>
          <span className={styles.chipOutline}>BAMBINO PLUS · DF54 V4</span>
        </div>
      </section>

      <section aria-labelledby="t-icons" className={styles.section}>
        <h2 id="t-icons" className={styles.label}>
          ICONS
        </h2>
        <ul className={styles.icons}>
          {Object.entries(icons).map(([name, IconComponent]) => (
            <li key={name}>
              <IconComponent />
              <span>{name.replace("Icon", "")}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="t-colours" className={styles.section}>
        <h2 id="t-colours" className={styles.label}>
          COULEURS
        </h2>
        <ul className={styles.swatches}>
          {colours.map((c) => (
            <li key={c.name}>
              <span className={styles.swatch} style={{ background: `var(--${c.name})` }} />
              <span className={styles.swatchName}>--{c.name}</span>
              <span className={styles.swatchHex}>{c.hex}</span>
              <span className={styles.swatchUse}>{c.use}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="t-ink" className={`${styles.section} ${styles.onInk}`}>
        <h2 id="t-ink" className={styles.labelOnInk}>
          ON INK
        </h2>
        <p className={styles.stepMeta}>03 · 0:00</p>
        <p className={styles.serif} style={{ fontSize: 38 }}>
          {t.steps.shot}
        </p>
        <p className={styles.noteOnInk}>{t.cup.fullCrema}</p>
      </section>
    </main>
  );
}
