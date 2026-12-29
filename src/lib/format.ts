/**
 * Number and duration formatting for the app's language (units come from the catalogue).
 */
import { fill, LANGUAGE_TAG, t } from "@/i18n";

const oneDecimal = new Intl.NumberFormat(LANGUAGE_TAG, {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** Brew ratio as shown under the steps: 18 g in, 36 g out → "1:2,0" (in French). */
export function formatRatio(doseG: number, yieldG: number): string {
  if (!(doseG > 0) || !(yieldG >= 0)) return "1:–";
  return `1:${oneDecimal.format(yieldG / doseG)}`;
}

/**
 * Step time label: seconds from the shot start → "0:28", "−1:00", "3:05".
 * Uses a true minus sign (U+2212), as in the mockup.
 */
export function formatStepTime(seconds: number): string {
  const sign = seconds < 0 ? "−" : "";
  const abs = Math.round(Math.abs(seconds));
  const m = Math.floor(abs / 60);
  const s = abs % 60;
  return `${sign}${m}:${String(s).padStart(2, "0")}`;
}

/** Brew duration: 28 → "28 s", 180 → "3 min", 195 → "3 min 15". */
export function formatDuration(seconds: number): string {
  const s = Math.round(seconds);
  if (s < 60) return fill(t.units.seconds, { value: s });
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return rest === 0
    ? fill(t.units.minutes, { value: m })
    : fill(t.units.minutesSeconds, { min: m, sec: String(rest).padStart(2, "0") });
}

/** Weight in grams as shown everywhere: 18 → "18 g". */
export function grams(value: number | string): string {
  return fill(t.units.grams, { value });
}

/** A diameter on a button: 54 → "54 MM". */
export function millimetres(value: number): string {
  return fill(t.units.millimetres, { value });
}

/** Two-digit number, as in "N° 01". */
export function formatNum(n: number): string {
  return String(n).padStart(2, "0");
}

const upToOneDecimal = new Intl.NumberFormat(LANGUAGE_TAG, { maximumFractionDigits: 1 });

/** A number without its unit: 18 → "18", 18.5 → "18,5" (in French). */
export function formatQuantity(value: number): string {
  return upToOneDecimal.format(value);
}

/** Weight in grams with a decimal: 18 → "18 g", 18.5 → "18,5 g" (in French). */
export function formatGrams(g: number): string {
  return fill(t.units.gramsNoBreak, { value: formatQuantity(g) });
}

/** Grind setting: 14 → "14", 14.5 → "14,5" (in French). */
export function formatGrind(value: number): string {
  return formatQuantity(value);
}

/** Average rating, one decimal: 4.333 → "4,3" (in French). */
export function formatRating(value: number): string {
  return oneDecimal.format(value);
}

/** A number as people type it, with a comma or a point; null: not one (yet). */
export function parseNumber(text: string): number | null {
  const clean = text.trim().replace(",", ".");
  return /^\d+(\.\d*)?$/.test(clean) ? Number(clean) : null;
}

const dayFormat = new Intl.DateTimeFormat(LANGUAGE_TAG, {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** A day (YYYY-MM-DD) on a label: "29 DÉC." (in French). */
export function formatDay(day: string): string {
  return dayFormat.format(new Date(`${day}T00:00:00Z`)).toLocaleUpperCase(LANGUAGE_TAG);
}
