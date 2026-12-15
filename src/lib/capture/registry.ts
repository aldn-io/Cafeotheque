import "server-only";
import { createClient } from "@/lib/supabase/server";
import { bagToDraft, parseQuantity } from "./coffee";
import { takeCaptureCall } from "./limit";
import { CoffeeDraft, type CaptureResult } from "./schemas";
import { normaliseRegistryRecord, fakeExternals } from "./vision";
import { LOCALE } from "@/i18n";
import fakes from "./fakes.json";

/** Barcode that the fake registry knows (e2e). Valid EAN-13. */
export const FAKE_KNOWN_BARCODE = fakes.knownBarcode;

/** Open Food Facts fields; product names come per language (product_name_fr, _en…). */
const OFF_FIELDS = `product_name,product_name_${LOCALE},brands,quantity,origins,countries,categories_tags`;

type Found = { draft: CoffeeDraft; complete: boolean };

/**
 * CODE mode: a scanned barcode → a coffee, always as the registry (Open Food Facts) says. Its
 * answer, once complete, is kept as a coffee (keep() below): the same barcode scanned again, by
 * anyone, finds it without asking again. Only the barcode leaves the server.
 */
export async function lookupBarcode(
  code: string,
): Promise<CaptureResult<{ draft: CoffeeDraft; complete: boolean }>> {
  const supabase = await createClient();
  const { data: known } = await supabase
    .from("coffees")
    .select("id, name, region, country, roaster, roast, process, weight_g")
    .eq("barcode", code)
    .maybeSingle();
  if (known) {
    return {
      ok: true,
      value: {
        complete: true,
        draft: {
          coffeeId: known.id,
          name: known.name,
          region: known.region,
          country: known.country,
          roaster: known.roaster,
          roast: known.roast,
          process: known.process,
          weightG: known.weight_g,
          barcode: code,
          source: "registry",
          preGround: false,
        },
      },
    };
  }

  let product: Record<string, unknown> | null = null;
  if (fakeExternals()) {
    product = code === FAKE_KNOWN_BARCODE ? fakes.registryProduct : null;
  } else {
    try {
      const res = await fetch(
        `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${OFF_FIELDS}`,
        { headers: { "User-Agent": "MaCafeotheque/0.1" }, signal: AbortSignal.timeout(6000) },
      );
      const body = (await res.json()) as { status?: number; product?: Record<string, unknown> };
      product = body.status === 1 && body.product ? body.product : null;
    } catch {
      return { ok: false, error: "registryDown", fallback: "photo" };
    }
  }

  if (!product) {
    return { ok: false, error: "notInRegistry", fallback: "photo" };
  }
  const categories = (product.categories_tags as string[] | undefined) ?? [];
  // Category tags are language-prefixed identifiers: "en:coffees", "fr:cafes-en-grains"…
  if (!categories.some((c) => /coffee|caf[eé]/i.test(c))) {
    return { ok: false, error: "notACoffee", fallback: "photo" };
  }

  const refused = await takeCaptureCall("registry");
  const reading = refused
    ? ({ ok: false, error: refused } as const)
    : await normaliseRegistryRecord(product);
  if (reading.ok) {
    return keep(supabase, bagToDraft(reading.value, { barcode: code, source: "registry" }));
  }

  // Not read by Gemini (not invited, past the limit, not answering): the record's fields as they are.
  // The name is often the product's ("Ground coffee 250 g"), so it never becomes the shared registry
  // coffee, which nobody can edit: the form opens on it, for the user to check and complete.
  const name = String(product[`product_name_${LOCALE}`] ?? product.product_name ?? "").trim();
  const { draft } = bagToDraft(
    {
      is_coffee_bag: true,
      name: name || null,
      region: null,
      country:
        String(product.origins ?? "")
          .split(",")[0]
          ?.trim() || null,
      roaster:
        String(product.brands ?? "")
          .split(",")[0]
          ?.trim() || null,
      roast: null,
      process: null,
      weight_g: parseQuantity(product.quantity as string | undefined),
      pre_ground: false,
      confidence: "low",
    },
    { barcode: code, source: "registry" },
  );
  return { ok: true, value: { draft, complete: false } };
}

/**
 * A complete registry answer becomes the registry coffee for its barcode (registry_coffee: kept
 * as the registry said, nobody edits it). An incomplete one is not kept: what the user fills in
 * makes a coffee of their own, without the barcode.
 */
async function keep(
  supabase: Awaited<ReturnType<typeof createClient>>,
  found: Found,
): Promise<CaptureResult<Found>> {
  const d = found.draft;
  if (found.complete && d.barcode && CoffeeDraft.safeParse(d).success) {
    const { data: id, error } = await supabase.rpc("registry_coffee", {
      p_barcode: d.barcode,
      p_name: d.name,
      p_region: d.region,
      p_country: d.country,
      p_roaster: d.roaster,
      p_roast: d.roast as never,
      p_process: d.process as string,
      p_weight_g: d.weightG as number,
    });
    if (id) return { ok: true, value: { complete: true, draft: { ...d, coffeeId: id } } };
    console.error("[capture] registry coffee not kept:", error?.message);
  }
  return { ok: true, value: found };
}
