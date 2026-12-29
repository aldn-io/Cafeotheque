/**
 * UI text. Every string a person can read or hear (labels, aria-labels, titles, errors,
 * units) lives in `messages/<locale>.json`, never in code. `fr` is the reference catalogue
 * (the mockup's copy); every other catalogue has exactly the same keys (i18n.test.ts).
 *
 *   import { t, fill, plural } from "@/i18n";
 *   t.dial.journal                             → "Le carnet"
 *   fill(t.common.number, { num: "01" })       → "N° 01"
 *   plural(t.rating.ratings, 2)                → "2 NOTES" (in French)
 */
import { createElement, Fragment, type ReactNode } from "react";
import en from "./messages/en.json";
import fr from "./messages/fr.json";

export type Messages = typeof fr;

const CATALOGUES = { fr, en } satisfies Record<string, Messages>;

export type Locale = keyof typeof CATALOGUES;
export const LOCALES = Object.keys(CATALOGUES) as Locale[];

const isLocale = (v: unknown): v is Locale => typeof v === "string" && v in CATALOGUES;

/** The app's language, chosen at build time with NEXT_PUBLIC_LOCALE (default: fr). */
export const LOCALE: Locale = isLocale(process.env.NEXT_PUBLIC_LOCALE)
  ? process.env.NEXT_PUBLIC_LOCALE
  : "fr";

/** The current language's catalogue. */
export const t: Messages = CATALOGUES[LOCALE];

/** BCP 47 tag for Intl formatting ("fr-FR"). */
export const LANGUAGE_TAG = t.meta.languageTag;

export type ErrorKey = keyof Messages["errors"];

/** Replaces `{name}` placeholders: fill("N° {num}", { num: "01" }) → "N° 01". */
export function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

const pluralRules = new Intl.PluralRules(LANGUAGE_TAG);

/** Picks the plural form for `n` and fills `{n}` (and any other placeholder). */
export function plural(
  forms: { one: string; other: string },
  n: number,
  vars: Record<string, string | number> = {},
): string {
  const form = pluralRules.select(n) === "one" ? forms.one : forms.other;
  return fill(form, { n, ...vars });
}

/**
 * A sentence with one element inside, e.g. a bold e-mail address or a link:
 * around("Sent to {email}.", "email", <strong>…</strong>) → Sent to <strong>…</strong>.
 */
export function around(template: string, name: string, node: ReactNode): ReactNode {
  const [before, after = ""] = template.split(`{${name}}`);
  return createElement(Fragment, null, before, node, after);
}
