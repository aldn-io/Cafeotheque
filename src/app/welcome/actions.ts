"use server";

import { redirect } from "next/navigation";
import { invalidate, TAGS } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ErrorKey } from "@/i18n";

export interface WelcomeState {
  error?: ErrorKey;
}

export async function saveFirstName(_prev: WelcomeState, form: FormData): Promise<WelcomeState> {
  const firstName = String(form.get("firstName") ?? "")
    .trim()
    .replace(/\s+/g, " ");
  if (firstName.length < 1 || firstName.length > 40) {
    return { error: "firstNameInvalid" };
  }

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  if (!id) redirect("/sign-in");

  const { error } = await supabase.from("profiles").update({ first_name: firstName }).eq("id", id);
  if (error) return { error: "firstNameNotSaved" };

  invalidate(TAGS.profile);
  redirect("/");
}
