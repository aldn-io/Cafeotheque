"use server";

import { redirect } from "next/navigation";
import type { ErrorKey } from "@/i18n";
import { invalidate, TAGS } from "@/lib/auth";
import { applianceToDraft } from "@/lib/capture/coffee";
import { parseImageDataUrl } from "@/lib/capture/image";
import { takeCaptureCall } from "@/lib/capture/limit";
import { ApplianceDraft, type CaptureResult } from "@/lib/capture/schemas";
import { identifyAppliance } from "@/lib/capture/vision";
import { createClient } from "@/lib/supabase/server";

async function requireSession() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/sign-in");
  return { supabase, userId };
}

/** The equipment card: Gemini identifies the appliance on the photo. */
export async function identifyPhoto(dataUrl: string): Promise<CaptureResult<ApplianceDraft>> {
  await requireSession();
  const image = parseImageDataUrl(dataUrl);
  if (!image) return { ok: false, error: "photoNotSent" };
  const refused = await takeCaptureCall("appliance");
  if (refused) return { ok: false, error: refused, fallback: "manual" };

  const reading = await identifyAppliance(image);
  if (!reading.ok) return reading;
  if (!reading.value.is_coffee_appliance) {
    return { ok: false, error: "notAppliance", fallback: "manual" };
  }
  return { ok: true, confidence: reading.value.confidence, value: applianceToDraft(reading.value) };
}

/** "Put on my counter": on the next free shelf slot; a first grinder becomes the active one. */
export async function addEquipment(raw: unknown): Promise<{ error?: ErrorKey }> {
  const parsed = ApplianceDraft.safeParse(raw);
  if (!parsed.success) return { error: "applianceMissingModel" };
  const d = parsed.data;

  const { supabase, userId } = await requireSession();
  const [{ data: last }, { data: profile }] = await Promise.all([
    supabase
      .from("equipment")
      .select("shelf_slot")
      .order("shelf_slot", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("profiles").select("active_grinder_id").maybeSingle(),
  ]);

  const { data: row, error } = await supabase
    .from("equipment")
    .insert({
      user_id: userId,
      type: d.type,
      brand: d.brand,
      model: d.model,
      shelf_slot: (last?.shelf_slot ?? 0) + 1,
      source: d.source,
      grind_scale: d.grindScale,
    })
    .select("id")
    .single();
  if (error || !row) {
    console.error("[capture] add equipment failed:", error?.message);
    return { error: "applianceNotPlaced" };
  }

  if (d.type === "grinder" && !profile?.active_grinder_id) {
    await supabase.from("profiles").update({ active_grinder_id: row.id }).eq("id", userId);
  }

  invalidate(TAGS.equipment, TAGS.profile);
  // Redirect from here: the fresh shelf comes back with this response. A client-side push could
  // first show the profile Next kept mounted, without the new piece.
  redirect("/profile");
}
