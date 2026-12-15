/**
 * The staff: the editable step list of the recipe editor.
 * Three skeleton rows follow the steppers (grind, shot, stop); the user adds steps, extras
 * and notes between them and reorders everything.
 */
import type { StepKind } from "@/data/types";
import { fill, t } from "@/i18n";
import { formatGrind, formatStepTime } from "./format";
import type { StoredStep } from "./steps";

export interface StaffParams {
  /** Null: pre-ground coffee, nothing to set. */
  grind: number | null;
  dose: number;
  out: number;
  time: number;
}

export type StaffItem =
  | { id: string; kind: "grind" | "shot" | "stop"; note?: string }
  | { id: string; kind: "step" | "extra"; label: string; time: string; note?: string };

export type AddKind = "step" | "extra";

export function initialStaff(): StaffItem[] {
  return [
    { id: "grind", kind: "grind" },
    { id: "shot", kind: "shot" },
    { id: "stop", kind: "stop" },
  ];
}

/**
 * The staff of a recipe as it was written (mine, opened in the editor): its rows in order, with
 * their notes. A skeleton row it lacks comes back where a new recipe has it.
 */
export function staffFromSteps(steps: StoredStep[]): StaffItem[] {
  const items: StaffItem[] = steps.map((s, i) => {
    const note = s.note || undefined;
    if (s.kind === "grind" || s.kind === "shot" || s.kind === "stop") {
      return { id: s.kind, kind: s.kind, note };
    }
    return {
      // Not newId(): Date.now() fails the server prerender.
      id: `w${i}`,
      kind: s.extra ? "extra" : "step",
      label: s.label ?? "",
      time: s.meta ?? "",
      note,
    };
  });
  const has = (kind: StaffItem["kind"]) => items.some((i) => i.kind === kind);
  if (!has("grind")) items.unshift({ id: "grind", kind: "grind" });
  if (!has("shot")) {
    items.splice(items.findIndex((i) => i.kind === "grind") + 1, 0, { id: "shot", kind: "shot" });
  }
  if (!has("stop")) items.push({ id: "stop", kind: "stop" });
  return items;
}

/** Text shown for a row; skeleton rows follow the steppers. */
export function rowLabel(item: StaffItem, p: StaffParams): string {
  switch (item.kind) {
    case "grind":
      return p.grind === null
        ? t.edit.rows.preGround
        : fill(t.edit.rows.grind, { grind: formatGrind(p.grind) });
    case "shot":
      return t.edit.rows.shot;
    case "stop":
      return fill(t.edit.rows.stop, { out: p.out });
    default:
      return item.label;
  }
}

export function rowTime(item: StaffItem, p: StaffParams): string {
  switch (item.kind) {
    case "grind":
      return formatStepTime(-60);
    case "shot":
      return formatStepTime(0);
    case "stop":
      return formatStepTime(p.time);
    default:
      return item.time;
  }
}

export const isSkeleton = (item: StaffItem) =>
  item.kind === "grind" || item.kind === "shot" || item.kind === "stop";

/** Where new rows go: just before the last row (the insertion row sits there too). */
export function insertIndex(items: StaffItem[]): number {
  return Math.max(0, items.length - 1);
}

let seq = 0;
export const newId = () => `n${Date.now().toString(36)}${(seq++).toString(36)}`;

export function addRow(items: StaffItem[], kind: AddKind, id = newId()): StaffItem[] {
  const at = insertIndex(items);
  const row: StaffItem = { id, kind, label: "", time: "" };
  return [...items.slice(0, at), row, ...items.slice(at)];
}

/** "+ note": a note on the row just above the insertion row. Returns that row's id. */
export function noteTarget(items: StaffItem[]): string | undefined {
  return items[insertIndex(items) - 1]?.id;
}

export function addNote(items: StaffItem[], id: string): StaffItem[] {
  return items.map((it) => (it.id === id && it.note === undefined ? { ...it, note: "" } : it));
}

export function updateRow(
  items: StaffItem[],
  id: string,
  patch: { label?: string; time?: string; note?: string | undefined },
): StaffItem[] {
  return items.map((it) => {
    if (it.id !== id) return it;
    if (isSkeleton(it)) return "note" in patch ? { ...it, note: patch.note } : it;
    return { ...it, ...patch } as StaffItem;
  });
}

export function removeRow(items: StaffItem[], id: string): StaffItem[] {
  return items.filter((it) => it.id !== id || isSkeleton(it));
}

export function moveRow(items: StaffItem[], from: number, to: number): StaffItem[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) {
    return items;
  }
  const next = [...items];
  const [row] = next.splice(from, 1);
  next.splice(to, 0, row);
  return next;
}

/** A step as sent to `publish_recipe` (database column names). */
/** A step as saved: generated steps by kind only (lib/steps.ts words them when shown). */
export interface StepInput {
  kind: StepKind;
  meta: string;
  label: string | null;
  note: string | null;
  is_extra: boolean;
  extra_object: "chocolate" | null;
  at_s: number | null;
}

/** "0:30", "1:05", "45", "−1:00" → seconds; anything else → null. */
export function parseStepTime(text: string): number | null {
  const t = text.trim().replace("−", "-");
  const m = /^(-)?(?:(\d{1,2}):)?(\d{1,2})$/.exec(t);
  if (!m) return null;
  const s = Number(m[2] ?? 0) * 60 + Number(m[3]);
  return m[1] ? -s : s;
}

/** The rows of the staff as recipe steps; empty added rows are dropped. */
export function staffToSteps(items: StaffItem[], p: StaffParams): StepInput[] {
  // An extra that mentions chocolate drops a melting square into the cup.
  const chocolate = new RegExp(t.steps.chocolateWords, "i");
  const steps: StepInput[] = [];
  for (const it of items) {
    const note = it.note?.trim() || null;
    const generated = { meta: "", label: null, note, is_extra: false, extra_object: null };
    switch (it.kind) {
      case "grind":
        steps.push({ kind: "grind", ...generated, at_s: null });
        break;
      case "shot":
        steps.push({ kind: "shot", ...generated, at_s: 0 });
        break;
      case "stop":
        steps.push({ kind: "stop", ...generated, at_s: p.time });
        break;
      default: {
        const label = it.label.trim();
        if (!label) break;
        const time = it.time.trim();
        steps.push({
          kind: "step",
          meta: time,
          label,
          note,
          is_extra: it.kind === "extra",
          extra_object: it.kind === "extra" && chocolate.test(label) ? "chocolate" : null,
          at_s: parseStepTime(time),
        });
      }
    }
  }
  return steps;
}
