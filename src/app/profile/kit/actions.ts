"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { Kit } from "@/data/types";
import type { ErrorKey } from "@/i18n";
import { invalidate, TAGS } from "@/lib/auth";
import { BASKET_G } from "@/lib/kit";
import { createClient } from "@/lib/supabase/server";

const Answers = z
  .strictObject({
    wdt: z.boolean().nullable(),
    leveler: z.boolean().nullable(),
    puckScreen: z.boolean().nullable(),
    basketMm: z.number().int().min(40).max(70).nullable(),
    basketSize: z.enum(["single", "double"]).nullable(),
    basketG: z.number().int().min(BASKET_G.min).max(BASKET_G.max).nullable(),
    basketWall: z.enum(["single", "dual"]).nullable(),
  })
  .partial();

/** Keeps the answers given about my small tools and basket; the others stay as they were. */
export async function saveKit(answers: Partial<Kit>): Promise<{ error?: ErrorKey }> {
  const parsed = Answers.safeParse(answers);
  if (!parsed.success) return { error: "kitNotSaved" };
  const k = parsed.data;

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/sign-in");

  // A key left out (undefined) is not sent, so its column does not change.
  const { error } = await supabase.from("kits").upsert({
    user_id: userId,
    wdt: k.wdt,
    leveler: k.leveler,
    puck_screen: k.puckScreen,
    basket_mm: k.basketMm,
    basket_size: k.basketSize,
    basket_g: k.basketG,
    basket_wall: k.basketWall,
  });
  if (error) {
    console.error("[kit] not saved:", error.message);
    return { error: "kitNotSaved" };
  }

  invalidate(TAGS.kit);
  return {};
}
