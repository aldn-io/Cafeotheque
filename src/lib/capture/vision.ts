import "server-only";
import type { z } from "zod";
import { LOCALE } from "@/i18n";
import fakes from "./fakes.json";
import { askGemini, type GeminiPart, type GeminiQuestion } from "./gemini";
import { ApplianceReading, BagReading, type CaptureResult } from "./schemas";

/**
 * Gemini reads what the camera saw (PLAN.md §1b): a light model for the bag's printed text, a
 * stronger one to tell appliances apart, both overridable by env. The key is server-only.
 */

const MODELS = {
  bag: process.env.GEMINI_MODEL_BAG || "gemini-3.5-flash-lite",
  appliance: process.env.GEMINI_MODEL_EQUIPMENT || "gemini-3.8-flash",
};

/** The app's language, in English, for the instructions ("French"). */
const LANGUAGE = new Intl.DisplayNames(["en"], { type: "language" }).of(LOCALE) ?? "English";

const BAG_SYSTEM = `You read photos of coffee bags for a coffee app.
Report only what is printed on the bag. When a field is not printed or not readable, return null: never guess.
Write the country and process in ${LANGUAGE}. Keep names (coffee, region, farm, roaster) as printed.`;

const APPLIANCE_SYSTEM = `You identify coffee appliances (espresso machines, grinders, scales, kettles) on photos for a coffee app.
Give brand and model only when you recognise them from the photo; otherwise null.
For a grinder, give the numbers of its adjustment dial when they are visible or well known for that model; otherwise null.
Write descriptions in ${LANGUAGE}, short.`;

const REGISTRY_SYSTEM = `You normalise coffee product records from a public product database for a coffee app.
Use only the record's fields. When a field cannot be derived from them, return null: never guess.
Write the country and process in ${LANGUAGE}.`;

type Image = { mediaType: "image/jpeg" | "image/png" | "image/webp"; data: string };

/** In e2e (and locally on demand) the external services are replaced by fixed answers. */
export function fakeExternals(): boolean {
  const local = /127\.0\.0\.1|localhost/.test(process.env.SUPABASE_URL ?? "");
  return process.env.CAPTURE_FAKE === "1" && local;
}

const FAKE_BAG = fakes.bag as BagReading;
/** The mockup's label (design/canvas/Ajouter.dc.html), so screenshot tests can compare. */
const FAKE_REGISTRY = fakes.registry as BagReading;
const FAKE_APPLIANCE = fakes.appliance as ApplianceReading;

async function ask<S extends z.ZodType>(
  schema: S,
  question: Omit<GeminiQuestion, "key">,
): Promise<CaptureResult<z.infer<S>>> {
  const key = process.env.GEMINI_KEY;
  if (!key) {
    console.error("[capture] GEMINI_KEY is not set: photo reading is off");
    return { ok: false, error: "geminiNoKey", fallback: "manual" };
  }
  return askGemini(schema, { key, ...question });
}

const imagePart = (img: Image): GeminiPart => ({
  type: "image",
  mime_type: img.mediaType,
  data: img.data,
});

/** PHOTO mode: what the bag says. */
export async function readBag(img: Image): Promise<CaptureResult<BagReading>> {
  if (fakeExternals()) return { ok: true, value: FAKE_BAG, confidence: "high" };
  return ask(BagReading, {
    model: MODELS.bag,
    thinking: "low", // extraction of printed text
    system: BAG_SYSTEM,
    input: [imagePart(img), { type: "text", text: "Read this coffee bag." }],
  });
}

/** The equipment card: which appliance this is. */
export async function identifyAppliance(img: Image): Promise<CaptureResult<ApplianceReading>> {
  if (fakeExternals()) return { ok: true, value: FAKE_APPLIANCE, confidence: "medium" };
  return ask(ApplianceReading, {
    model: MODELS.appliance,
    thinking: "medium", // recognition, close models
    system: APPLIANCE_SYSTEM,
    input: [imagePart(img), { type: "text", text: "Which appliance is this?" }],
  });
}

/** CODE mode: an Open Food Facts record put into our shape (text only, no image). */
export async function normaliseRegistryRecord(
  record: Record<string, unknown>,
): Promise<CaptureResult<BagReading>> {
  if (fakeExternals()) return { ok: true, value: FAKE_REGISTRY, confidence: "high" };
  return ask(BagReading, {
    model: MODELS.bag,
    thinking: "low",
    system: REGISTRY_SYSTEM,
    input: [{ type: "text", text: JSON.stringify(record) }],
  });
}
