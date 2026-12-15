"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { StatusDot, TwoLines } from "@/components/Bits";
import { PillButton } from "@/components/Buttons";
import { AskForAccess } from "@/components/capture/AskForAccess";
import {
  CameraScanner,
  type CameraHandle,
  type CameraState,
} from "@/components/capture/CameraScanner";
import { PhotoButton } from "@/components/capture/PhotoButton";
import { BagInViewfinder } from "@/components/illustrations";
import { CloseIcon, PlusIcon } from "@/components/icons";
import { Screen } from "@/components/Screen";
import { Viewfinder } from "@/components/Viewfinder";
import type { PhotoAccess } from "@/lib/capture/access";
import { NAME_MAX, sameCoffee } from "@/lib/capture/coffee";
import { ROASTS, type CoffeeDraft } from "@/lib/capture/schemas";
import { settle } from "@/lib/capture/settle";
import { fill, t } from "@/i18n";
import { fitVar, SCREEN_WIDTH } from "@/lib/fit";
import { grams } from "@/lib/format";
import { origin } from "@/lib/origin";
import { haptic, DIAL, useSurfaceDrag } from "@/lib/lift";
import { addCoffee, readBagPhoto, scanCode } from "./actions";
import styles from "./add-coffee.module.css";

const MODES = ["code", "photo", "manual"] as const;
type Mode = (typeof MODES)[number];

/** Decorative barcode bars (width, gap before) as in the mockup. */
const BARS: [number, number][] = [
  [3, 0],
  [1, 0],
  [2, 2],
  [4, 0],
  [1, 3],
  [2, 0],
  [3, 2],
  [1, 0],
  [4, 3],
  [2, 0],
  [1, 2],
  [3, 0],
  [2, 3],
  [1, 0],
  [4, 2],
  [2, 0],
];

const EMPTY: CoffeeDraft = {
  coffeeId: null,
  name: "",
  region: "",
  country: "",
  roaster: "",
  roast: null,
  process: null,
  weightG: null,
  barcode: null,
  source: "manual",
  preGround: false,
};

/**
 * Add a coffee: scan, photograph or type it; it prints as a label, then goes on the dial. The view
 * under the dial on the home page (app/Home.tsx): dragging its top bar or viewfinder down, or ✕,
 * drops back to the dial.
 */
export function AddCoffee({
  nextNum,
  photos,
  camera,
  onStored,
}: {
  nextNum: string;
  photos: PhotoAccess;
  /** Adding is under way: the camera may start (and ask for permission). Never on the dial. */
  camera: boolean;
  /** The coffee is in the collection (the page's data already shows it): back to the dial. */
  onStored: () => void;
}) {
  const { zone, go } = useSurfaceDrag({ direction: "down" });
  const [mode, setMode] = useState<Mode>("code");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<CoffeeDraft | null>(null);
  const [form, setForm] = useState<CoffeeDraft>(EMPTY);
  /** How the bag was bought: read on the photo, else the user says. */
  const [preGround, setPreGround] = useState(false);
  const [printKey, setPrintKey] = useState(0);
  const [typing, setTyping] = useState(false);
  const [lastCode, setLastCode] = useState<string | null>(null);
  const cameraRef = useRef<CameraHandle>(null);
  const [cameraState, setCameraState] = useState<CameraState>("starting");
  const cameraOff = cameraState === "unavailable";
  const [saving, startSaving] = useTransition();

  // In MANUEL the label is the form, live; elsewhere it is what was found. A scanned coffee opened
  // in the form stays the registry's (its barcode, linked) until a field changes: from then on it
  // is a coffee of my own, without the barcode.
  const formComplete = Boolean(form.name.trim());
  const label =
    mode === "manual"
      ? found && sameCoffee(form, found)
        ? found
        : formComplete
          ? form
          : null
      : found;

  /** One camera for CODE and PHOTO. People photos are not read for only scan. */
  const filming = camera && (mode === "code" || (mode === "photo" && photos === "allowed"));

  function print(draft: CoffeeDraft) {
    setFound(draft);
    setPreGround(draft.preGround);
    setPrintKey((k) => k + 1);
    setError(null);
  }

  /** An incomplete reading opens the form: what the user fills in makes a coffee of their own. */
  function complete(draft: CoffeeDraft, message: string) {
    const source = draft.source === "registry" ? "manual" : draft.source;
    setForm({ ...draft, source, coffeeId: null, barcode: null });
    setPreGround(draft.preGround);
    setMode("manual");
    setError(message);
  }

  async function onCode(code: string) {
    if (busy || code === lastCode) return;
    setLastCode(code);
    setTyping(false);
    setBusy(t.addCoffee.searching);
    setError(null);
    const r = await settle(scanCode(code), { ok: false, error: "noAnswer" });
    setBusy(null);
    if (!r.ok) return setError(t.errors[r.error]);
    if (r.value.complete) print(r.value.draft);
    else complete(r.value.draft, t.addCoffee.registryIncomplete);
  }

  async function onPhoto(dataUrl: string) {
    setBusy(t.addCoffee.reading);
    setError(null);
    setFound(null);
    const r = await settle(readBagPhoto(dataUrl), { ok: false, error: "noAnswer" });
    setBusy(null);
    if (!r.ok) return setError(t.errors[r.error]);
    if (r.value.complete) print(r.value.draft);
    else complete(r.value.draft, t.addCoffee.photoIncomplete);
  }

  /** Photographs what the viewfinder shows. */
  function takePhoto() {
    let dataUrl: string;
    try {
      dataUrl = cameraRef.current!.take();
    } catch {
      return setError(t.errors.photoUnreadable);
    }
    haptic(30);
    onPhoto(dataUrl);
  }

  function switchMode(m: Mode) {
    setMode(m);
    setError(null);
    setTyping(false);
    // A new photo: what was found before would leave no way to take it.
    if (m === "photo") {
      setFound(null);
      setLastCode(null);
    }
    if (m === "manual" && found) {
      setForm({ ...found, source: "manual", coffeeId: null, barcode: null });
    }
  }

  function store() {
    if (!label) return;
    startSaving(async () => {
      const r = await settle(addCoffee({ ...label, preGround }), { error: "noAnswer" as const });
      if (r.error) return setError(t.errors[r.error]);
      onStored();
    });
  }

  const vfStatus =
    busy ??
    (mode === "code"
      ? cameraOff
        ? t.addCoffee.cameraOff
        : t.addCoffee.aim
      : mode === "photo"
        ? photos === "allowed"
          ? t.addCoffee.photoHint
          : t.access.byInvitation
        : t.addCoffee.describe);

  return (
    <Screen tone="ink" bare>
      <div className={styles.top} {...zone}>
        <Link
          href={DIAL}
          aria-label={t.common.close}
          className={styles.close}
          data-view-focus
          onClick={go}
        >
          <CloseIcon />
        </Link>
        <div className={`${styles.tabs} t-label`} role="group" aria-label={t.addCoffee.modesLabel}>
          {MODES.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={m === mode}
              className={styles.tab}
              onClick={() => switchMode(m)}
            >
              {t.addCoffee.modes[m]}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.viewfinder} {...zone}>
        <Viewfinder>
          {filming && (
            <CameraScanner
              ref={cameraRef}
              onCode={onCode}
              scanning={mode === "code"}
              paused={Boolean(busy)}
              held={mode === "photo" && Boolean(busy || found)}
              fallback={<BagInViewfinder />}
              onState={setCameraState}
            />
          )}
          {!filming && mode !== "manual" && <BagInViewfinder />}
          {mode === "manual" && (
            <form className={styles.form} onSubmit={(e) => e.preventDefault()}>
              <Field label={t.addCoffee.fields.name} wide>
                <input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder={t.addCoffee.fields.namePlaceholder}
                  maxLength={NAME_MAX}
                  required
                />
              </Field>
              <Field label={t.addCoffee.fields.origin}>
                <input
                  value={form.region}
                  onChange={(e) => setForm({ ...form, region: e.target.value })}
                  placeholder={t.addCoffee.fields.originPlaceholder}
                  maxLength={NAME_MAX}
                />
              </Field>
              <Field label={t.addCoffee.fields.country}>
                <input
                  value={form.country}
                  onChange={(e) => setForm({ ...form, country: e.target.value })}
                  placeholder={t.addCoffee.fields.countryPlaceholder}
                  maxLength={NAME_MAX}
                />
              </Field>
              <Field label={t.addCoffee.fields.roaster}>
                <input
                  value={form.roaster}
                  onChange={(e) => setForm({ ...form, roaster: e.target.value })}
                  maxLength={80}
                />
              </Field>
              <Field label={t.addCoffee.fields.weight}>
                <input
                  value={form.weightG ?? ""}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      weightG: Number(e.target.value.replace(/\D/g, "")) || null,
                    })
                  }
                  inputMode="numeric"
                  placeholder={t.addCoffee.fields.weightPlaceholder}
                />
              </Field>
              <Field label={t.addCoffee.fields.roast} wide>
                <select
                  value={form.roast ?? ""}
                  onChange={(e) =>
                    setForm({ ...form, roast: (e.target.value || null) as CoffeeDraft["roast"] })
                  }
                >
                  <option value="">{t.common.none}</option>
                  {ROASTS.map((r) => (
                    <option key={r} value={r}>
                      {t.roast[r]}
                    </option>
                  ))}
                </select>
              </Field>
            </form>
          )}
          {mode !== "manual" && (
            <div className={styles.vfBar}>
              <StatusDot>{vfStatus}</StatusDot>
              {mode === "code" && !typing && (
                <button type="button" className={styles.vfLink} onClick={() => setTyping(true)}>
                  {t.addCoffee.typeCode}
                </button>
              )}
            </div>
          )}
          {mode === "code" && typing && (
            <form
              className={styles.typeCode}
              onSubmit={(e) => {
                e.preventDefault();
                const code = String(new FormData(e.currentTarget).get("code") ?? "");
                setLastCode(null);
                onCode(code.replace(/\D/g, ""));
              }}
            >
              <label htmlFor="code" className="t-label-s">
                {t.addCoffee.barcode}
              </label>
              <input
                id="code"
                name="code"
                inputMode="numeric"
                autoComplete="off"
                autoFocus
                placeholder={t.addCoffee.barcodePlaceholder}
                maxLength={14}
              />
              <button type="submit">{t.addCoffee.ok}</button>
            </form>
          )}
        </Viewfinder>
      </div>

      <div
        className={styles.printer}
        data-asking={(mode === "photo" && !label && photos === "ask") || undefined}
      >
        {/* The label feeds out from under the slot bar; the paper window clips it. */}
        <div className={styles.paper}>
          {label ? (
            // Prints when it appears (found, or the manual form first complete); typing after
            // that updates it in place, and correcting by hand keeps the printed label.
            <article
              key={printKey}
              className={styles.label}
              aria-label={fill(t.addCoffee.labelOf, { name: label.name })}
            >
              <StatusDot>{t.addCoffee.source[label.source]}</StatusDot>
              <div className={styles.labelMain}>
                <div className={styles.labelText}>
                  <h1
                    className={`${styles.name} t-display`}
                    style={fitVar(label.name, { width: `${SCREEN_WIDTH} - 150px` })}
                  >
                    <TwoLines>{label.name}</TwoLines>
                  </h1>
                  <p className={styles.origin}>
                    <TwoLines>
                      {[...origin(label), label.roaster || t.addCoffee.unknownRoaster].join(" · ")}
                    </TwoLines>
                  </p>
                </div>
                <p className={styles.numWeight}>
                  {fill(t.common.number, { num: nextNum })}
                  <br />
                  {label.weightG ? grams(label.weightG) : ""}
                </p>
              </div>
              <div className={styles.bars} aria-hidden="true">
                {BARS.map(([w, gap], i) => (
                  <span key={i} style={{ width: w, marginLeft: gap }} />
                ))}
              </div>
              <div className={styles.foot}>
                <p className={styles.code}>{label.barcode ?? t.addCoffee.noBarcode}</p>
                <div className={styles.bought} role="group" aria-label={t.addCoffee.bought}>
                  {[false, true].map((ground) => (
                    <button
                      key={String(ground)}
                      type="button"
                      aria-pressed={preGround === ground}
                      className={`${styles.boughtOption} t-label-xs`}
                      onClick={() => setPreGround(ground)}
                    >
                      {ground ? t.common.preGroundLabel : t.addCoffee.beans}
                    </button>
                  ))}
                </div>
              </div>
              <svg
                aria-hidden="true"
                className={styles.tear}
                width="330"
                height="10"
                viewBox="0 0 330 10"
                preserveAspectRatio="none"
              >
                <path
                  d="M0 0h330v0L319 10 308 0 297 10 286 0 275 10 264 0 253 10 242 0 231 10 220 0 209 10 198 0 187 10 176 0 165 10 154 0 143 10 132 0 121 10 110 0 99 10 88 0 77 10 66 0 55 10 44 0 33 10 22 0 11 10 0 0z"
                  fill="var(--paper-raised)"
                />
              </svg>
            </article>
          ) : (
            <>
              <h1 className="visually-hidden">{t.addCoffee.heading}</h1>
              <p className={styles.waiting}>
                {mode === "manual" ? t.addCoffee.waitingManual : t.addCoffee.waiting}
              </p>
            </>
          )}
        </div>
        <div className={styles.slot} aria-hidden="true" />
      </div>

      <div className={styles.actions}>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        {mode === "photo" && !label && photos !== "none" ? (
          photos === "allowed" ? (
            cameraOff ? (
              // No live picture: the phone's own camera, or a file.
              <PhotoButton onPhoto={onPhoto} onError={setError} disabled={Boolean(busy)}>
                {t.addCoffee.takePhoto}
              </PhotoButton>
            ) : (
              <PillButton
                variant="accent"
                onClick={takePhoto}
                disabled={cameraState !== "live" || Boolean(busy)}
              >
                {t.addCoffee.takePhoto}
              </PillButton>
            )
          ) : (
            <AskForAccess variant="accent" />
          )
        ) : (
          <PillButton
            variant="accent"
            icon={<PlusIcon />}
            onClick={store}
            disabled={!label || saving || Boolean(busy)}
          >
            {saving ? t.addCoffee.storing : t.addCoffee.store}
          </PillButton>
        )}
        {mode === "code" && (
          <button
            type="button"
            className={styles.secondary}
            onClick={() => switchMode(photos === "allowed" ? "photo" : "manual")}
          >
            {photos === "allowed" ? t.addCoffee.wrongCoffee : t.addCoffee.wrongCoffeeByHand}
          </button>
        )}
        {mode === "photo" && (
          <button type="button" className={styles.secondary} onClick={() => switchMode("manual")}>
            {label ? t.addCoffee.correct : t.addCoffee.noPhoto}
          </button>
        )}
        {mode === "manual" && (
          <button type="button" className={styles.secondary} onClick={() => switchMode("code")}>
            {t.addCoffee.scanInstead}
          </button>
        )}
      </div>
    </Screen>
  );
}

function Field({
  label,
  wide,
  children,
}: {
  label: string;
  wide?: boolean;
  children: React.ReactElement;
}) {
  return (
    <label className={styles.field} data-wide={wide || undefined}>
      <span className="t-label-xs">{label}</span>
      {children}
    </label>
  );
}
