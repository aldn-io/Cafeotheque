"use server";

import { redirect, RedirectType } from "next/navigation";
import { z } from "zod";
import type { ErrorKey } from "@/i18n";
import { invalidate, TAGS } from "@/lib/auth";
import { GRIND_MAX, GRIND_STEP } from "@/lib/dial";
import { createClient } from "@/lib/supabase/server";

const Day = z.iso.date();

const Cup = z
  .object({
    coffeeId: z.uuid(),
    brewedOn: Day,
    verdict: z.enum(["bad", "fair", "good"]),
    grind: z.number().min(0).max(GRIND_MAX).multipleOf(GRIND_STEP).nullable(),
    doseG: z.number().int().min(1).max(100),
    // Null: no scale, no timer.
    yieldG: z.number().min(1).max(2000).nullable(),
    timeS: z.number().int().min(1).max(3600).nullable(),
    taste: z.enum(["sour", "balanced", "bitter"]).nullable(),
    flow: z.enum(["even", "one_side", "spurts"]).nullable(),
    puck: z.enum(["flat", "tilted", "holed"]).nullable(),
    moisture: z.enum(["soaked", "wet", "dryish", "dry"]).nullable(),
    note: z.string().trim().max(400),
    roastedOn: Day.nullable(),
  })
  // What to change depends on the taste; a good cup has nothing to change.
  .refine((c) => c.verdict === "good" || c.taste !== null);

export type CupInput = z.input<typeof Cup>;

/** Notes a cup in one of my coffees' journal, then opens its advice in place of the form. */
export async function saveTasting(input: CupInput): Promise<{ error?: ErrorKey }> {
  const parsed = Cup.safeParse(input);
  if (!parsed.success) return { error: "tastingIncomplete" };
  const c = parsed.data;

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/sign-in");

  // First what can be sent twice: a cup is only noted once everything else is.
  const { error: roastError } = await supabase
    .from("user_coffees")
    .update({ roasted_on: c.roastedOn })
    .eq("coffee_id", c.coffeeId);
  if (roastError) {
    console.error("[tasting] roast date not saved:", roastError.message);
    return { error: "tastingNotSaved" };
  }

  // The database only takes cups of coffees on my dial.
  const { data: row, error } = await supabase
    .from("tastings")
    .insert({
      coffee_id: c.coffeeId,
      brewed_on: c.brewedOn,
      verdict: c.verdict,
      grind: c.grind,
      dose_g: c.doseG,
      yield_g: c.yieldG,
      time_s: c.timeS,
      taste: c.taste,
      flow: c.flow,
      puck: c.puck,
      moisture: c.moisture,
      note: c.note || null,
    })
    .select("id")
    .single();
  if (error) {
    console.error("[tasting] not saved:", error.message);
    return { error: "tastingNotSaved" };
  }

  invalidate(TAGS.tastings, TAGS.collection);
  redirect(`/tasting/${row.id}`, RedirectType.replace);
}
