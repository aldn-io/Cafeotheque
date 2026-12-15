"use client";

import Link from "next/link";
import { useLayoutEffect, useState, useTransition } from "react";
import { LeaderRow, StatusDot } from "@/components/Bits";
import { PillButton } from "@/components/Buttons";
import { AskForAccess } from "@/components/capture/AskForAccess";
import { PhotoButton } from "@/components/capture/PhotoButton";
import { ApplianceInViewfinder } from "@/components/illustrations";
import { CloseIcon } from "@/components/icons";
import { Screen } from "@/components/Screen";
import { Shared } from "@/components/Transitions";
import { Viewfinder } from "@/components/Viewfinder";
import type { EquipmentType } from "@/data/types";
import type { PhotoAccess } from "@/lib/capture/access";
import type { ApplianceDraft } from "@/lib/capture/schemas";
import { settle } from "@/lib/capture/settle";
import { directed } from "@/lib/directed";
import { fill, LANGUAGE_TAG, t, type ErrorKey } from "@/i18n";
import { formatScale, TYPE_LABEL } from "@/lib/equipment";
import { COVER_OUT, shared } from "@/lib/transitions";
import { addEquipment, identifyPhoto } from "./actions";
import styles from "./add-equipment.module.css";

const TYPES: EquipmentType[] = ["machine", "grinder", "scale", "kettle", "other"];

const EMPTY: ApplianceDraft = {
  type: "grinder",
  brand: null,
  model: "",
  kind: null,
  usage: null,
  grindScale: null,
  source: "manual",
};

type Phase = "idle" | "busy" | "found" | "manual";

type Props = { slot: string; photos: PhotoAccess };

/**
 * The equipment card, empty each time it opens. Next keeps the page mounted but hidden once left
 * (Activity), the last appliance still on it: leaving clears it.
 */
export function AddEquipment(props: Props) {
  const [visit, setVisit] = useState(0);
  useLayoutEffect(() => () => setVisit((v) => v + 1), []);
  return <EquipmentCard key={visit} {...props} />;
}

/** Photo → Gemini names the appliance → a museum label → onto the shelf. */
function EquipmentCard({ slot, photos }: Props) {
  // Without photo reading, straight to the form.
  const [phase, setPhase] = useState<Phase>(photos === "allowed" ? "idle" : "manual");
  const [draft, setDraft] = useState<ApplianceDraft>(EMPTY);
  const [photo, setPhoto] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  async function onPhoto(dataUrl: string) {
    setPhoto(dataUrl);
    setPhase("busy");
    setError(null);
    const r = await settle(identifyPhoto(dataUrl), { ok: false, error: "noAnswer" });
    if (r.ok) {
      setDraft(r.value);
      setPhase("found");
    } else {
      setError(t.errors[r.error]);
      setPhase(r.fallback === "manual" ? "manual" : "idle");
    }
  }

  function correct() {
    setDraft((d) => ({ ...d, source: "manual" }));
    setPhase("manual");
    setError(null);
  }

  function place() {
    startSaving(async () => {
      // On success the action redirects to the profile: the card goes back down over it.
      const placed: { error?: ErrorKey } = {};
      const r = await settle(
        directed(COVER_OUT, () => addEquipment(draft), placed),
        {
          error: "noAnswer",
        },
      );
      if (r.error) setError(t.errors[r.error]);
    });
  }

  const status = t.addEquipment.status[phase];

  const name = [draft.brand, draft.model].filter(Boolean).join(" ");
  const canPlace = (phase === "found" || phase === "manual") && draft.model.trim().length > 0;

  return (
    <Screen tone="ink">
      <div className={styles.top}>
        <Link
          href="/profile"
          transitionTypes={COVER_OUT}
          aria-label={t.common.close}
          className={styles.close}
        >
          <CloseIcon />
        </Link>
        <span className={`${styles.heading} t-label`}>{t.addEquipment.kicker}</span>
        <span className={styles.spacer} />
      </div>

      <div className={styles.viewfinder}>
        <Shared name={shared.shelfSlot}>
          <Viewfinder status={<StatusDot>{status}</StatusDot>}>
            {photo && (
              // A local data URL: next/image would add nothing here.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="" className={styles.photo} />
            )}
            <ApplianceInViewfinder />
          </Viewfinder>
        </Shared>
      </div>

      {(phase === "idle" || phase === "busy") && (
        <h1 className="visually-hidden">{t.addEquipment.heading}</h1>
      )}
      {(phase === "found" || phase === "manual") && (
        <article className={styles.card} aria-labelledby="card-name">
          <span className={styles.screw} data-pos="tl" aria-hidden="true" />
          <span className={styles.screw} data-pos="tr" aria-hidden="true" />
          <span className={styles.screw} data-pos="bl" aria-hidden="true" />
          <span className={styles.screw} data-pos="br" aria-hidden="true" />
          <p className="t-label-xs muted">
            {fill(t.addEquipment.caption, { slot, type: TYPE_LABEL[draft.type] })}
          </p>

          {phase === "found" ? (
            <>
              <h1 id="card-name" className={`${styles.name} t-display`}>
                {name}
              </h1>
              <div className={styles.rows}>
                <LeaderRow
                  size="compact"
                  label={t.addEquipment.kind}
                  value={draft.kind ?? t.common.none}
                />
                <LeaderRow
                  size="compact"
                  label={t.addEquipment.usage}
                  value={draft.usage ?? t.common.none}
                />
                {draft.type === "grinder" && (
                  <LeaderRow
                    size="compact"
                    label={t.addEquipment.graduation}
                    value={formatScale(draft.grindScale)}
                  />
                )}
              </div>
            </>
          ) : (
            <form className={styles.form} onSubmit={(e) => e.preventDefault()}>
              <h1 id="card-name" className="visually-hidden">
                {t.addEquipment.correctHeading}
              </h1>
              <label className={styles.field}>
                <span>{t.addEquipment.type}</span>
                <select
                  value={draft.type}
                  onChange={(e) => {
                    const type = e.target.value as EquipmentType;
                    setDraft({
                      ...draft,
                      type,
                      grindScale: type === "grinder" ? draft.grindScale : null,
                    });
                  }}
                >
                  {TYPES.map((type) => (
                    <option key={type} value={type}>
                      {TYPE_LABEL[type].toLocaleLowerCase(LANGUAGE_TAG)}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                <span>{t.addEquipment.brand}</span>
                <input
                  value={draft.brand ?? ""}
                  onChange={(e) => setDraft({ ...draft, brand: e.target.value || null })}
                  maxLength={40}
                />
              </label>
              <label className={styles.field}>
                <span>{t.addEquipment.model}</span>
                <input
                  value={draft.model}
                  onChange={(e) => setDraft({ ...draft, model: e.target.value })}
                  maxLength={80}
                  placeholder={t.addEquipment.modelPlaceholder}
                  aria-describedby="model-hint"
                  required
                />
              </label>
              <p id="model-hint" className={styles.fieldHint}>
                {t.addEquipment.modelHint}
              </p>
              {draft.type === "grinder" && (
                <fieldset className={styles.scale}>
                  <legend>{t.addEquipment.scaleLegend}</legend>
                  {(
                    [
                      ["min", t.addEquipment.scaleFrom],
                      ["max", t.addEquipment.scaleTo],
                      ["majorEvery", t.addEquipment.scaleEvery],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key}>
                      <span>{label}</span>
                      <input
                        inputMode="decimal"
                        value={draft.grindScale?.[key] ?? ""}
                        onChange={(e) => {
                          const n = Number(e.target.value.replace(",", "."));
                          const base = draft.grindScale ?? { min: 0, max: 30, majorEvery: 5 };
                          setDraft({
                            ...draft,
                            grindScale: { ...base, [key]: Number.isFinite(n) ? n : 0 },
                          });
                        }}
                      />
                    </label>
                  ))}
                </fieldset>
              )}
            </form>
          )}
        </article>
      )}

      <div className={styles.actions}>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        {phase === "idle" || phase === "busy" ? (
          <PhotoButton onPhoto={onPhoto} onError={setError} disabled={phase === "busy"}>
            {phase === "busy" ? t.addEquipment.looking : t.addEquipment.takePhoto}
          </PhotoButton>
        ) : (
          <PillButton variant="accent" onClick={place} disabled={!canPlace || saving}>
            {saving ? t.addEquipment.placing : t.addEquipment.place}
          </PillButton>
        )}
        {photos === "ask" && <AskForAccess variant="outline" />}
        {phase === "found" && (
          <button type="button" className={styles.secondary} onClick={correct}>
            {t.addEquipment.correct}
          </button>
        )}
        {(phase === "idle" || phase === "busy") && (
          <button type="button" className={styles.secondary} onClick={correct}>
            {t.addEquipment.noPhoto}
          </button>
        )}
      </div>
    </Screen>
  );
}
