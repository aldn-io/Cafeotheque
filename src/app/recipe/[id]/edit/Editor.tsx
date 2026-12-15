"use client";

import { useActionState, useLayoutEffect, useRef, useState } from "react";
import { Chip } from "@/components/Bits";
import { BackLink, PillButton } from "@/components/Buttons";
import { ArrowLeftIcon } from "@/components/icons";
import { Screen } from "@/components/Screen";
import { directed } from "@/lib/directed";
import { formatGrind, formatRatio, grams } from "@/lib/format";
import {
  initialStaff,
  staffToSteps,
  type StaffItem,
  type StaffParams as Params,
} from "@/lib/staff";
import { publishRecipe, type PublishState, type Share } from "./actions";
import { DeleteRecipe } from "./DeleteRecipe";
import styles from "./editor.module.css";
import { Staff } from "./Staff";
import { fill, LANGUAGE_TAG, t } from "@/i18n";
import { BACK } from "@/lib/transitions";

const FIELDS: {
  key: Exclude<keyof Params, "grind">;
  label: string;
  show: (v: number) => string;
}[] = [
  { key: "dose", label: t.common.dose, show: grams },
  { key: "out", label: t.common.yield, show: grams },
  { key: "time", label: t.common.time, show: (v) => fill(t.units.seconds, { value: v }) },
];

function Stepper({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (delta: number) => void;
}) {
  const lower = label.toLocaleLowerCase(LANGUAGE_TAG);
  return (
    <div className={styles.stepper} role="group" aria-label={lower}>
      <span className="t-label-xs muted">{label}</span>
      <div className={styles.stepperRow}>
        <button
          type="button"
          aria-label={fill(t.edit.decrease, { field: lower })}
          onClick={() => onChange(-1)}
        >
          −
        </button>
        <output className="t-figure" aria-live="polite">
          {value}
        </output>
        <button
          type="button"
          aria-label={fill(t.edit.increase, { field: lower })}
          onClick={() => onChange(1)}
        >
          +
        </button>
      </div>
    </div>
  );
}

interface EditorProps {
  /** The coffee the recipe is for. */
  coffeeId: string;
  backHref: string;
  coffeeName: string;
  gear: string;
  signature: string;
  initial: Params;
  /** Mine, changed in place; otherwise a new recipe. */
  mine?: { id: string; published: boolean; title: string; staff: StaffItem[] };
}

/**
 * Next keeps the page mounted but hidden once left (Activity), with what was written on it. That
 * keeps a recipe not saved yet; once a new one is saved, the next starts from scratch, when the
 * page shows again: its values are up to date by then.
 */
export function Editor(props: EditorProps) {
  const [written, setWritten] = useState(0);
  const saved = useRef(false);
  useLayoutEffect(() => {
    if (!saved.current) return;
    saved.current = false;
    setWritten((n) => n + 1);
  }, []);
  return (
    <RecipeForm
      key={written}
      {...props}
      onSaved={() => {
        saved.current = !props.mine;
      }}
    />
  );
}

function RecipeForm({
  coffeeId,
  backHref,
  coffeeName,
  gear,
  signature,
  initial,
  mine,
  onSaved,
}: EditorProps & { onSaved: () => void }) {
  const [p, setP] = useState(initial);
  const [items, setItems] = useState<StaffItem[]>(() => mine?.staff ?? initialStaff());
  // Saved, the action redirects to the coffee's recipes, which slide back in.
  const [state, publish, publishing] = useActionState(
    async (prev: PublishState, form: FormData) => {
      const result = await directed(BACK, () => publishRecipe(prev, form), "saved" as const);
      if (result !== "saved") return result;
      onSaved();
      return {};
    },
    {},
  );
  const [share, setShare] = useState<Share>("everyone");
  const change = (key: keyof Params) => (delta: number) =>
    setP((prev) => ({ ...prev, [key]: Math.max(0, (prev[key] ?? 0) + delta) }));

  return (
    <Screen>
      <div className={styles.top}>
        <BackLink href={backHref} icon={<ArrowLeftIcon />}>
          {t.edit.cancel}
        </BackLink>
        <h1 className="t-label muted">{mine ? t.edit.headingMine : t.edit.heading}</h1>
      </div>

      <form className={styles.form} action={publish}>
        <input type="hidden" name="coffee" value={coffeeId} />
        {mine && <input type="hidden" name="recipe" value={mine.id} />}
        <input type="hidden" name="params" value={JSON.stringify(p)} />
        <input type="hidden" name="steps" value={JSON.stringify(staffToSteps(items, p))} />
        <div className={styles.titleBlock}>
          <label htmlFor="title" className="t-label-s muted">
            {t.edit.titleLabel}
          </label>
          <input
            id="title"
            name="title"
            defaultValue={mine?.title}
            placeholder={t.edit.titlePlaceholder}
            className={`${styles.title} t-display`}
          />
          <div className={styles.chips}>
            <Chip variant="ink">{fill(t.edit.for, { coffee: coffeeName })}</Chip>
            {gear && <Chip variant="outline">{gear}</Chip>}
          </div>
        </div>

        <div className={styles.grid}>
          {p.grind === null ? (
            <div className={styles.stepper}>
              <span className="t-label-xs muted">{t.common.grind}</span>
              <span className={`${styles.preGround} t-display`}>{t.common.preGround}</span>
            </div>
          ) : (
            <Stepper
              label={t.common.grind}
              value={formatGrind(p.grind)}
              onChange={change("grind")}
            />
          )}
          {FIELDS.map((f) => (
            <Stepper
              key={f.key}
              label={f.label}
              value={f.show(p[f.key])}
              onChange={change(f.key)}
            />
          ))}
        </div>

        <section className={styles.staff} aria-labelledby="staff">
          <h2 id="staff" className="t-label-s muted">
            {t.edit.staff}
          </h2>
          <Staff params={p} items={items} setItems={setItems} />
          <p className={styles.ratio}>
            {fill(t.common.ratio, { ratio: formatRatio(p.dose, p.out) })}
          </p>
        </section>

        <div className={styles.publish}>
          {state.error && (
            <p className={styles.error} role="alert">
              {t.errors[state.error]}
            </p>
          )}
          {mine?.published ? (
            // Published, it stays so: other people may have rated it or brewed it.
            <PillButton
              variant="ink"
              type="submit"
              name="share"
              value="everyone"
              disabled={publishing}
            >
              {publishing ? t.edit.keeping : t.edit.save}
            </PillButton>
          ) : (
            <>
              <PillButton
                variant="ink"
                type="submit"
                name="share"
                value="everyone"
                disabled={publishing}
                onClick={() => setShare("everyone")}
              >
                {publishing && share === "everyone" ? t.edit.publishing : t.edit.publish}
              </PillButton>
              <div className={styles.keep}>
                <PillButton
                  variant="outline"
                  size="m"
                  type="submit"
                  name="share"
                  value="me"
                  disabled={publishing}
                  onClick={() => setShare("me")}
                >
                  {publishing && share === "me" ? t.edit.keeping : t.edit.keep}
                </PillButton>
              </div>
            </>
          )}
          <p className={`${styles.signed} t-label-s muted`}>
            {fill(t.edit.signed, { name: signature })}
          </p>
        </div>
      </form>
      {mine && (
        <div className={styles.delete}>
          <DeleteRecipe recipeId={mine.id} coffeeId={coffeeId} />
        </div>
      )}
    </Screen>
  );
}
