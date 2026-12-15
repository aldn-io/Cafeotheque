/**
 * What the capture flows read, whatever the source (barcode registry, bag photo, appliance photo,
 * manual entry). Zod schemas double as the Gemini structured-output format and as validation.
 */
import { z } from "zod";
import type { ErrorKey } from "@/i18n";

export const ROASTS = ["light", "medium", "dark"] as const;
export const CONFIDENCE = ["high", "medium", "low"] as const;

/** A coffee bag, as printed on it. Unreadable fields are null: never guessed. */
export const BagReading = z.object({
  is_coffee_bag: z.boolean().describe("False when the photo does not show a bag of coffee."),
  name: z
    .string()
    .nullable()
    .describe(
      "The coffee's own name as printed, often the biggest text (Yuppie, Finca El Paraíso, Blend Maison). Not the roaster or brand, the weight, or a plain description (ground coffee, 100% arabica) unless nothing else names it.",
    ),
  region: z
    .string()
    .nullable()
    .describe(
      "Origin region as printed (Guji, Huila, Tolima); the farm or terroir only when no region is printed.",
    ),
  country: z
    .string()
    .nullable()
    .describe(
      "Origin country, in the language the instructions ask for. Null when the bag names none, or only says EU / non-EU.",
    ),
  roaster: z.string().nullable().describe("Roaster or brand name as printed."),
  roast: z.enum(ROASTS).nullable().describe("Roast level, only when printed or shown on a scale."),
  process: z
    .string()
    .nullable()
    .describe("Process when printed (washed, natural, honey), in the language asked for."),
  weight_g: z.number().int().nullable().describe("Net weight in grams (250, 1000)."),
  pre_ground: z
    .boolean()
    .describe("True only when the bag says the coffee is ground (ground, moulu), not whole beans."),
  confidence: z
    .enum(CONFIDENCE)
    .describe("How sure the reading of name, region, country and roaster is."),
});
export type BagReading = z.infer<typeof BagReading>;

/** An appliance on the photo. The graduation is a suggestion: the user confirms it. */
export const ApplianceReading = z.object({
  is_coffee_appliance: z.boolean().describe("False when the photo shows no coffee appliance."),
  type: z.enum(["machine", "grinder", "scale", "kettle", "other"]),
  brand: z.string().nullable(),
  model: z.string().nullable(),
  kind: z
    .string()
    .nullable()
    .describe(
      "Short, in the language asked for: burr type for a grinder (54 mm flat burrs), boiler for a machine.",
    ),
  usage: z
    .string()
    .nullable()
    .describe("Short, in the language asked for: espresso · filter, espresso."),
  grind_scale: z
    .object({
      min: z.number(),
      max: z.number(),
      major_every: z.number().describe("Step between numbered marks on the dial."),
    })
    .nullable()
    .describe("Grinders only: the numbers on the adjustment dial, when visible or well known."),
  confidence: z.enum(CONFIDENCE),
});
export type ApplianceReading = z.infer<typeof ApplianceReading>;

/** A coffee ready to be shown on the label and added. */
export const CoffeeDraft = z.object({
  coffeeId: z.uuid().nullable(), // set when the coffee already exists in the shared base
  name: z.string().trim().min(1).max(60),
  region: z.string().trim().max(60), // "" when not known, as the country
  country: z.string().trim().max(60),
  roaster: z.string().trim().max(80),
  roast: z.enum(ROASTS).nullable(),
  process: z.string().trim().max(40).nullable(),
  weightG: z.number().int().positive().max(100_000).nullable(),
  barcode: z
    .string()
    .regex(/^\d{8,14}$/)
    .nullable(),
  source: z.enum(["registry", "photo", "manual"]),
  /** Bought ground: no grind setting. About my bag, not the coffee (lib/capture/coffee.ts). */
  preGround: z.boolean(),
});
export type CoffeeDraft = z.infer<typeof CoffeeDraft>;

/** An appliance ready to stand on the shelf. */
export const ApplianceDraft = z.object({
  type: z.enum(["machine", "grinder", "scale", "kettle", "other"]),
  brand: z.string().trim().max(40).nullable(),
  model: z.string().trim().min(1).max(80),
  kind: z.string().trim().max(60).nullable(),
  usage: z.string().trim().max(60).nullable(),
  grindScale: z
    .object({ min: z.number(), max: z.number(), majorEvery: z.number().positive() })
    .refine((s) => s.max > s.min, "max must exceed min")
    .nullable(),
  source: z.enum(["photo", "manual"]),
});
export type ApplianceDraft = z.infer<typeof ApplianceDraft>;

/** Result of a capture step, as returned to the client. */
export type CaptureResult<T> =
  | { ok: true; value: T; confidence?: (typeof CONFIDENCE)[number] }
  | { ok: false; error: ErrorKey; fallback?: "photo" | "manual" };
