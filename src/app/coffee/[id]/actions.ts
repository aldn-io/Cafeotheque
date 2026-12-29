"use server";

import { redirect } from "next/navigation";
import type { ErrorKey } from "@/i18n";
import { invalidate, TAGS } from "@/lib/auth";
import { isMark } from "@/lib/ratings";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** My stars for one of my coffees: mine only, nobody else sees them. */
export async function rateCoffee(coffeeId: string, stars: number): Promise<{ error?: ErrorKey }> {
  if (!UUID.test(String(coffeeId)) || !isMark(stars)) return { error: "starsNotSaved" };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/sign-in");

  // RLS: only a row of my own collection can change.
  const { data: rows, error } = await supabase
    .from("user_coffees")
    .update({ stars })
    .eq("coffee_id", coffeeId)
    .select("coffee_id");
  if (error || !rows?.length) {
    if (error) console.error("[coffee] stars not saved:", error.message);
    return { error: "starsNotSaved" };
  }

  invalidate(TAGS.collection);
  return {};
}

export interface RemoveState {
  error?: ErrorKey;
}

/**
 * Takes a coffee off my dial (remove_coffee: my own collection only, with my stars and its
 * journal), then back to the dial.
 */
export async function removeCoffee(_prev: RemoveState, form: FormData): Promise<RemoveState> {
  const coffeeId = String(form.get("coffee") ?? "");
  if (!UUID.test(coffeeId)) return { error: "coffeeNotRemoved" };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/sign-in");

  const { error } = await supabase.rpc("remove_coffee", { p_coffee_id: coffeeId });
  if (error) {
    console.error("[coffee] not removed:", error.message);
    return { error: "coffeeNotRemoved" };
  }

  invalidate(TAGS.collection, TAGS.tastings);
  redirect("/");
}
