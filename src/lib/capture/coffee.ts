/**
 * Pure helpers for the capture flows (no I/O): turning readings into drafts, short codes,
 * Open Food Facts records, image sizes.
 */
import type { ApplianceDraft, ApplianceReading, BagReading, CoffeeDraft } from "./schemas";
import { t } from "@/i18n";

/** Two letters for the dial marker: "Guji" → "GU", "Él Paraíso" → "EL". */
export function shortCode(name: string): string {
  const letters = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z]/g, "")
    .toUpperCase();
  return (letters + "XX").slice(0, 2);
}

/** The longest name, region or country stored (supabase/migrations: coffees). */
export const NAME_MAX = 60;
const clip = (v: string | null) => (v ?? "").trim().slice(0, NAME_MAX).trim();

/**
 * A bag reading becomes a draft. A coffee with no name of its own goes by its region ("Guji");
 * with neither, it needs the manual form.
 */
export function bagToDraft(
  r: BagReading,
  extra: { barcode?: string | null; source: CoffeeDraft["source"] },
): { draft: CoffeeDraft; complete: boolean } {
  const draft: CoffeeDraft = {
    coffeeId: null,
    name: clip(r.name) || clip(r.region),
    region: clip(r.region),
    country: clip(r.country),
    roaster: r.roaster?.trim() ?? "",
    roast: r.roast,
    process: r.process?.trim() || null,
    weightG: r.weight_g && r.weight_g > 0 ? r.weight_g : null,
    barcode: extra.barcode ?? null,
    source: extra.source,
    // The registry does not say it every time: there, the user does.
    preGround: extra.source === "photo" && r.pre_ground,
  };
  return { draft, complete: Boolean(draft.name) };
}

/** The same coffee on the label: every field the form can change is equal (spaces aside).
 * Beans or pre-ground is not one: the registry's coffee stays the registry's either way. */
export function sameCoffee(a: CoffeeDraft, b: CoffeeDraft): boolean {
  const text = (v: string | null) => (v ?? "").trim();
  return (
    text(a.name) === text(b.name) &&
    text(a.region) === text(b.region) &&
    text(a.country) === text(b.country) &&
    text(a.roaster) === text(b.roaster) &&
    a.roast === b.roast &&
    text(a.process) === text(b.process) &&
    (a.weightG ?? null) === (b.weightG ?? null)
  );
}

export function applianceToDraft(r: ApplianceReading): ApplianceDraft {
  const s = r.grind_scale;
  return {
    type: r.type,
    brand: r.brand?.trim() || null,
    model: r.model?.trim() || t.addEquipment.defaultModel,
    kind: r.kind?.trim() || null,
    usage: r.usage?.trim() || null,
    grindScale:
      r.type === "grinder" && s && s.max > s.min && s.major_every > 0
        ? { min: s.min, max: s.max, majorEvery: s.major_every }
        : null,
    source: "photo",
  };
}

/** "250 g", "1 kg", "340g" → grams; anything else → null. */
export function parseQuantity(q: string | undefined | null): number | null {
  if (!q) return null;
  const m = /(\d+(?:[.,]\d+)?)\s*(kg|g)\b/i.exec(q);
  if (!m) return null;
  const n = Number(m[1].replace(",", "."));
  return Math.round(m[2].toLowerCase() === "kg" ? n * 1000 : n);
}

/** EAN-8 / UPC-A / EAN-13 / GTIN-14 check digit. */
export function isValidBarcode(code: string): boolean {
  if (!/^\d{8}$|^\d{12,14}$/.test(code)) return false;
  const digits = code.split("").map(Number);
  const check = digits.pop()!;
  const sum = digits.reverse().reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/** Long edge cap for photos sent to Gemini: enough to read small print on a bag. */
export const MAX_IMAGE_EDGE = 1568;

export function fitWithin(width: number, height: number, max = MAX_IMAGE_EDGE) {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}
