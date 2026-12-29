"use server";

import { redirect } from "next/navigation";
import type { ErrorKey } from "@/i18n";
import { invalidate, TAGS } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface DeleteState {
  error?: ErrorKey;
}

/** Erases one of my cups (RLS: only mine), then back to its coffee's journal. */
export async function deleteTasting(_prev: DeleteState, form: FormData): Promise<DeleteState> {
  const id = String(form.get("tasting") ?? "");
  if (!UUID.test(id)) return { error: "tastingNotDeleted" };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/sign-in");

  const { data: rows, error } = await supabase
    .from("tastings")
    .delete()
    .eq("id", id)
    .select("coffee_id");
  if (error || !rows?.length) {
    if (error) console.error("[tasting] not deleted:", error.message);
    return { error: "tastingNotDeleted" };
  }

  invalidate(TAGS.tastings);
  redirect(`/coffee/${rows[0].coffee_id}`);
}
