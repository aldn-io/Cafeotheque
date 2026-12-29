"use server";

import { redirect } from "next/navigation";
import type { ErrorKey } from "@/i18n";
import { invalidate, TAGS } from "@/lib/auth";
import type { StaffParams, StepInput } from "@/lib/staff";
import { createClient } from "@/lib/supabase/server";

export interface PublishState {
  error?: ErrorKey;
}

export type Share = "everyone" | "me";

const KINDS = new Set(["grind", "shot", "stop", "step"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function inRange(n: unknown, min: number, max: number): n is number {
  return typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
}

function parseParams(raw: unknown): StaffParams | null {
  const p = raw as Partial<StaffParams> | null;
  return p && inRange(p.dose, 1, 100) && inRange(p.out, 1, 2000) && inRange(p.time, 1, 3600)
    ? { dose: p.dose, out: p.out, time: p.time }
    : null;
}

function parseSteps(raw: unknown): StepInput[] | null {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 40) return null;
  const out: StepInput[] = [];
  for (const s of raw as Partial<StepInput>[]) {
    if (!s.kind || !KINDS.has(s.kind)) return null;
    // Generated steps (grind, shot, stop) carry no text: they are worded when shown.
    const written = s.kind === "step";
    const label = written && typeof s.label === "string" ? s.label.trim() : "";
    const note = typeof s.note === "string" ? s.note.trim() : "";
    if ((written && (label.length < 1 || label.length > 200)) || note.length > 400) return null;
    out.push({
      kind: s.kind,
      meta: written && typeof s.meta === "string" ? s.meta.trim().slice(0, 40) : "",
      label: written ? label : null,
      note: note || null,
      is_extra: s.is_extra === true,
      extra_object: s.extra_object === "chocolate" ? "chocolate" : null,
      at_s: inRange(s.at_s, -3600, 3600) ? Math.round(s.at_s) : null,
    });
  }
  return out;
}

/** A new recipe, or (`recipe`) one of mine changed in place; publish_recipe checks. */
export async function publishRecipe(_prev: PublishState, form: FormData): Promise<PublishState> {
  const recipeId = form.get("recipe") === null ? null : String(form.get("recipe"));
  const publish = form.get("share") !== "me";
  const title = String(form.get("title") ?? "")
    .trim()
    .slice(0, 60);
  let params: StaffParams | null = null;
  let steps: StepInput[] | null = null;
  try {
    params = parseParams(JSON.parse(String(form.get("params") ?? "null")));
    steps = parseSteps(JSON.parse(String(form.get("steps") ?? "null")));
  } catch {
    // malformed JSON: handled below
  }
  if ((recipeId !== null && !UUID.test(recipeId)) || !params || !steps) {
    return { error: "recipeIncomplete" };
  }

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) redirect("/sign-in");

  const [{ data: profile }, { data: machines }] = await Promise.all([
    supabase.from("profiles").select("first_name").maybeSingle(),
    supabase
      .from("equipment")
      .select("brand, model")
      .eq("type", "machine")
      .order("shelf_slot")
      .limit(1),
  ]);
  if (!profile?.first_name) redirect("/welcome");

  // The machine is snapshotted: the recipe keeps saying what it was written for.
  const machine = machines?.[0];

  const { data: id, error } = await supabase.rpc("publish_recipe", {
    p_title: title,
    p_machine: [machine?.brand, machine?.model].filter(Boolean).join(" "),
    p_dose_g: params.dose,
    p_yield_g: params.out,
    p_time_s: params.time,
    p_preinfusion_s: 0,
    p_steps: steps as unknown as never,
    p_publish: publish,
    p_recipe_id: recipeId ?? undefined,
  });
  if (error || !id) {
    if (error) console.error("[recipe] not saved:", error.message);
    return { error: publish ? "recipeNotPublished" : "recipeNotSaved" };
  }

  invalidate(TAGS.recipes);
  redirect("/recipes");
}

export interface DeleteState {
  error?: ErrorKey;
}

/** RLS: only mine. */
export async function deleteRecipe(_prev: DeleteState, form: FormData): Promise<DeleteState> {
  const recipeId = String(form.get("recipe") ?? "");
  if (!UUID.test(recipeId)) return { error: "recipeNotDeleted" };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) redirect("/sign-in");

  const { data: rows, error } = await supabase
    .from("recipes")
    .delete()
    .eq("id", recipeId)
    .select("id");
  if (error || !rows?.length) {
    if (error) console.error("[recipe] not deleted:", error.message);
    return { error: "recipeNotDeleted" };
  }

  invalidate(TAGS.recipes);
  redirect("/recipes");
}
