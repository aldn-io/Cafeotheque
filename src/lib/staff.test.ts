import { describe, expect, it } from "vitest";
import { fill, t } from "@/i18n";
import { formatGrind } from "./format";
import {
  addNote,
  addRow,
  initialStaff,
  moveRow,
  noteTarget,
  removeRow,
  rowLabel,
  rowTime,
  updateRow,
} from "./staff";

const p = { grind: 14, dose: 18, out: 36, time: 28 };
const generated = { meta: "", label: null, note: null, is_extra: false, extra_object: null };

describe("staff", () => {
  it("starts with the mockup's skeleton, following the steppers", () => {
    const s = initialStaff();
    expect(s.map((i) => rowLabel(i, p))).toEqual([
      fill(t.edit.rows.grind, { grind: 14 }),
      t.edit.rows.shot,
      fill(t.edit.rows.stop, { out: 36 }),
    ]);
    expect(s.map((i) => rowTime(i, p))).toEqual(["−1:00", "0:00", "0:28"]);
  });

  it("writes half a step of grind as the app's language does", () => {
    const [grind] = initialStaff();
    expect(rowLabel(grind, { ...p, grind: 14.5 })).toBe(
      fill(t.edit.rows.grind, { grind: formatGrind(14.5) }),
    );
  });

  it("has no setting to give for pre-ground coffee", () => {
    const [grind] = initialStaff();
    expect(rowLabel(grind, { ...p, grind: null })).toBe(t.edit.rows.preGround);
  });

  it("adds steps and extras just before the last row", () => {
    let s = addRow(initialStaff(), "extra", "a");
    s = addRow(s, "step", "b");
    expect(s.map((i) => i.id)).toEqual(["grind", "shot", "a", "b", "stop"]);
    expect(s[2].kind).toBe("extra");
  });

  it('puts "+ note" on the row above the insertion row', () => {
    const s = addRow(initialStaff(), "step", "a");
    expect(noteTarget(s)).toBe("a");
    const withNote = addNote(s, "a");
    expect(withNote[2].note).toBe("");
    expect(addNote(updateRow(withNote, "a", { note: "x" }), "a")[2].note).toBe("x");
  });

  it("edits added rows, and only the note of skeleton rows", () => {
    let s = addRow(initialStaff(), "step", "a");
    s = updateRow(s, "a", { label: "Remuer", time: "0:30" });
    expect(rowLabel(s[2], p)).toBe("Remuer");
    expect(rowTime(s[2], p)).toBe("0:30");
    s = updateRow(s, "shot", { label: "ignored", note: "Auto pre-infusion" });
    expect(rowLabel(s[1], p)).toBe("Lancer le shot");
    expect(s[1].note).toBe("Auto pre-infusion");
  });

  it("removes added rows but keeps the skeleton", () => {
    const s = addRow(initialStaff(), "step", "a");
    expect(removeRow(s, "a").map((i) => i.id)).toEqual(["grind", "shot", "stop"]);
    expect(removeRow(s, "shot")).toHaveLength(4);
  });

  it("reorders rows", () => {
    const s = addRow(initialStaff(), "extra", "a");
    expect(moveRow(s, 2, 0).map((i) => i.id)).toEqual(["a", "grind", "shot", "stop"]);
    expect(moveRow(s, 0, 9)).toBe(s);
  });
});

describe("staffToSteps", () => {
  it("turns the editor rows into recipe steps", async () => {
    const { staffToSteps } = await import("./staff");
    let s = addRow(initialStaff(), "extra", "a");
    s = updateRow(s, "a", {
      label: "A square of chocolate at the bottom",
      time: "0:00",
      note: "It melts.",
    });
    s = addRow(s, "step", "b"); // left empty: dropped
    expect(staffToSteps(s, p)).toEqual([
      // Generated steps are saved by kind only; lib/steps.ts words them when shown.
      { kind: "grind", ...generated, at_s: null },
      { kind: "shot", ...generated, at_s: 0 },
      {
        kind: "step",
        meta: "0:00",
        label: "A square of chocolate at the bottom",
        note: "It melts.",
        is_extra: true,
        extra_object: "chocolate",
        at_s: 0,
      },
      { kind: "stop", ...generated, at_s: 28 },
    ]);
  });

  it("reads step times", async () => {
    const { parseStepTime } = await import("./staff");
    expect(parseStepTime("0:30")).toBe(30);
    expect(parseStepTime("1:05")).toBe(65);
    expect(parseStepTime("45")).toBe(45);
    expect(parseStepTime("−1:00")).toBe(-60);
    expect(parseStepTime("soon")).toBeNull();
  });
});

describe("staffFromSteps", () => {
  it("opens a recipe as it was written: rows, times, notes, extras", async () => {
    const { staffFromSteps, staffToSteps } = await import("./staff");
    const items = staffFromSteps([
      { id: "a", kind: "grind", note: "Fin" },
      { id: "b", kind: "step", meta: "0:05", label: "Pré-infuser" },
      { id: "c", kind: "shot" },
      { id: "d", kind: "step", meta: "", label: "Un carré", extra: { object: "chocolate" } },
      { id: "e", kind: "stop" },
    ]);
    expect(items.map((i) => i.kind)).toEqual(["grind", "step", "shot", "extra", "stop"]);
    expect(items[0]).toEqual({ id: "grind", kind: "grind", note: "Fin" });
    expect(items[1]).toMatchObject({ kind: "step", label: "Pré-infuser", time: "0:05" });
    // Saved again, it is the same recipe.
    expect(staffToSteps(items, p).map((s) => [s.kind, s.meta, s.label, s.at_s])).toEqual([
      ["grind", "", null, null],
      ["step", "0:05", "Pré-infuser", 5],
      ["shot", "", null, 0],
      ["step", "", "Un carré", null],
      ["stop", "", null, 28],
    ]);
  });

  it("puts back a skeleton row the recipe lacks", async () => {
    const { staffFromSteps } = await import("./staff");
    const items = staffFromSteps([{ id: "b", kind: "step", meta: "", label: "Verser" }]);
    expect(items.map((i) => i.kind)).toEqual(["grind", "shot", "step", "stop"]);
  });
});
