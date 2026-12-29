/** The answers to each question about the user's gear, as offered (labels from the catalogue). */
import type { Kit } from "@/data/types";
import { t } from "@/i18n";
import type { KitQuestion } from "./advice";
import { millimetres } from "./format";
import { DIAMETERS } from "./kit";

export interface KitAnswer<K extends KitQuestion = KitQuestion> {
  value: NonNullable<Kit[K]>;
  label: string;
}

const YES_NO = [
  { value: true, label: t.kit.yes },
  { value: false, label: t.kit.no },
];

export const KIT_ANSWERS: { [K in KitQuestion]: KitAnswer<K>[] } = {
  wdt: YES_NO,
  leveler: YES_NO,
  puckScreen: YES_NO,
  basketMm: DIAMETERS.map((mm) => ({ value: mm, label: millimetres(mm) })),
  basketSize: [
    { value: "single", label: t.kit.sizes.single },
    { value: "double", label: t.kit.sizes.double },
  ],
  basketWall: [
    { value: "single", label: t.kit.walls.single },
    { value: "dual", label: t.kit.walls.dual },
  ],
};
