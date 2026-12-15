"use server";

import { redirect } from "next/navigation";
import type { ErrorKey } from "@/i18n";
import { invalidate, TAGS } from "@/lib/auth";
import { bagToDraft, isValidBarcode, shortCode } from "@/lib/capture/coffee";
import { parseImageDataUrl } from "@/lib/capture/image";
import { takeCaptureCall } from "@/lib/capture/limit";
import { lookupBarcode } from "@/lib/capture/registry";
import { CoffeeDraft, type CaptureResult } from "@/lib/capture/schemas";
import { readBag } from "@/lib/capture/vision";
import { createClient } from "@/lib/supabase/server";

type Found = CaptureResult<{ draft: CoffeeDraft; complete: boolean }>;

async function requireSession() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/sign-in");
  return supabase;
}

/** CODE mode: a barcode read by the camera or typed in. */
export async function scanCode(code: string): Promise<Found> {
  await requireSession();
  const digits = String(code ?? "").replace(/\D/g, "");
  if (!isValidBarcode(digits)) {
    return { ok: false, error: "barcodeInvalid" };
  }
  return lookupBarcode(digits);
}

/** PHOTO mode: Gemini reads the bag. A reading is not the registry: the coffee has no barcode. */
export async function readBagPhoto(dataUrl: string): Promise<Found> {
  await requireSession();
  const image = parseImageDataUrl(dataUrl);
  if (!image) return { ok: false, error: "photoNotSent" };
  const refused = await takeCaptureCall("bag");
  if (refused) return { ok: false, error: refused, fallback: "manual" };

  const reading = await readBag(image);
  if (!reading.ok) return reading;
  if (!reading.value.is_coffee_bag) {
    return { ok: false, error: "notCoffeeBag", fallback: "manual" };
  }
  return {
    ok: true,
    confidence: reading.value.confidence,
    value: bagToDraft(reading.value, { barcode: null, source: "photo" }),
  };
}

/**
 * "Add to my coffee shelf": into the collection, on the dial at a starting grind. A registry
 * coffee by its id, as the scan found it (whatever else the draft says); anything else becomes a
 * coffee of my own, without a barcode.
 */
export async function addCoffee(raw: unknown): Promise<{ error?: ErrorKey; coffeeId?: string }> {
  const parsed = CoffeeDraft.safeParse(raw);
  if (!parsed.success) return { error: "coffeeMissingFields" };
  const d = parsed.data;

  const supabase = await requireSession();
  const [{ data: profile }, { data: grinders }] = await Promise.all([
    supabase.from("profiles").select("first_name, active_grinder_id").maybeSingle(),
    supabase.from("equipment").select("id, grind_scale").eq("type", "grinder").order("shelf_slot"),
  ]);
  if (!profile?.first_name) redirect("/welcome");

  // Where the grinder starts for it: mid-scale. The dial's − / + set the real one. Pre-ground,
  // there is nothing to set: null.
  const grinder = grinders?.find((g) => g.id === profile.active_grinder_id) ?? grinders?.[0];
  const scale = grinder?.grind_scale as { min: number; max: number } | null | undefined;
  const start = scale ? Math.round((scale.min + scale.max) / 2) : 14;

  const { data: coffeeId, error } = await supabase.rpc("add_coffee", {
    p_coffee_id: d.coffeeId as string,
    p_name: d.name,
    p_region: d.region,
    p_country: d.country,
    p_roaster: d.roaster,
    p_roast: d.roast as never,
    p_process: d.process as string,
    p_weight_g: d.weightG as number,
    p_source: d.source,
    p_short_code: shortCode(d.name),
    p_grind: (d.preGround ? null : start) as number,
  });
  if (error || !coffeeId) {
    console.error("[capture] add_coffee failed:", error?.message);
    return { error: "coffeeNotStored" };
  }

  invalidate(TAGS.collection, TAGS.recipes, TAGS.profile);
  return { coffeeId };
}
