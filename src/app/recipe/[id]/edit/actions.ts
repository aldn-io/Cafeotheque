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
  return p &&
    (p.grind === null || inRange(p.grind, 0, 200)) &&
    inRange(p.dose, 1, 100) &&
    inRange(p.out, 1, 2000) &&
    inRange(p.time, 1, 3600)
    ? { grind: p.grind, dose: p.dose, out: p.out, time: p.time }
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

/** A new recipe for `coffee`, or (`recipe`) one of mine changed in place; publish_recipe checks. */
export async function publishRecipe(_prev: PublishState, form: FormData): Promise<PublishState> {
  const coffeeId = String(form.get("coffee") ?? "");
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
  if (!UUID.test(coffeeId) || (recipeId !== null && !UUID.test(recipeId)) || !params || !steps) {
    return { error: "recipeIncomplete" };
  }

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) redirect("/sign-in");

  const [{ data: coffee }, { data: profile }, { data: equipment }] = await Promise.all([
    supabase.from("coffees").select("id").eq("id", coffeeId).maybeSingle(),
    supabase.from("profiles").select("first_name, active_grinder_id").maybeSingle(),
    supabase.from("equipment").select("id, type, brand, model, grind_scale").order("shelf_slot"),
  ]);
  if (!coffee) return { error: "coffeeGone" };
  if (!profile?.first_name) redirect("/welcome");

  // Equipment is snapshotted: the recipe keeps saying what it was written for.
  const label = (e?: { brand: string | null; model: string }) =>
    e ? [e.brand, e.model].filter(Boolean).join(" ") : "";
  const machine = equipment?.find((e) => e.type === "machine");
  const grinders = equipment?.filter((e) => e.type === "grinder") ?? [];
  // Pre-ground coffee: no grinder took part.
  const grinder =
    params.grind === null
      ? undefined
      : (grinders.find((g) => g.id === profile.active_grinder_id) ?? grinders[0]);

  const { data: id, error } = await supabase.rpc("publish_recipe", {
    p_coffee_id: coffee.id,
    p_title: title,
    p_machine: label(machine),
    p_grinder: label(grinder),
    p_grinder_scale: grinder?.grind_scale ?? null,
    p_grind: params.grind as number,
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
  // Back to the coffee's recipes, where it is listed.
  redirect(`/coffee/${coffeeId}`);
}

export interface DeleteState {
  error?: ErrorKey;
}

/** RLS: only mine. */
export async function deleteRecipe(_prev: DeleteState, form: FormData): Promise<DeleteState> {
  const recipeId = String(form.get("recipe") ?? "");
  const coffeeId = String(form.get("coffee") ?? "");
  if (!UUID.test(recipeId) || !UUID.test(coffeeId)) return { error: "recipeNotDeleted" };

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

  // A dial that had chosen it falls back (user_coffees.default_recipe_id is set null).
  invalidate(TAGS.recipes, TAGS.collection);
  redirect(`/coffee/${coffeeId}`);
}
