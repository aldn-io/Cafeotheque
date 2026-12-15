/**
 * Data access used by the screens, backed by Supabase as the signed-in user (RLS applies).
 *
 * Each read is a `use cache: private` function: it reads the session cookie, keeps its result
 * per browser session, and lets Next prefetch authenticated screens (needed for the
 * view-transition morphs). Callers sit behind <Suspense>. Server Actions refresh with invalidate().
 *
 */
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { LOCALE, t } from "@/i18n";
import { TAGS } from "@/lib/auth";
import { NO_STATS, type RecipeStats } from "@/lib/ratings";
import { wordStep, type StoredStep } from "@/lib/steps";
import type { Tables } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import type {
  CollectionEntry,
  Coffee,
  Equipment,
  GrindScale,
  Profile,
  Recipe,
  StepKind,
  RecipeStep,
} from "./types";

export interface CollectionItem {
  coffee: Coffee;
  entry: CollectionEntry;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const RECIPE_COLUMNS =
  "id, num, coffee_id, title, author_name, machine, grinder, grind, dose_g, yield_g, time_s, preinfusion_s, with_milk";
const COFFEE_COLUMNS = "id, name, region, country, roaster, roast, barcode, weight_g";

type RecipeRow = Pick<
  Tables<"recipes">,
  | "id"
  | "num"
  | "coffee_id"
  | "title"
  | "author_name"
  | "machine"
  | "grinder"
  | "grind"
  | "dose_g"
  | "yield_g"
  | "time_s"
  | "preinfusion_s"
  | "with_milk"
>;
type CoffeeRow = Pick<
  Tables<"coffees">,
  "id" | "name" | "region" | "country" | "roaster" | "roast" | "barcode" | "weight_g"
>;

type Client = Awaited<ReturnType<typeof createClient>>;

// ── Row → domain mapping ──────────────────────────────────────────────────────

function toCoffee(r: CoffeeRow): Coffee {
  return {
    id: r.id,
    name: r.name,
    region: r.region,
    country: r.country,
    roaster: r.roaster || t.common.roasterPlaceholder,
    roast: r.roast ?? "medium",
    barcode: r.barcode ?? undefined,
    weightG: r.weight_g ?? undefined,
  };
}

function toStoredStep(r: Tables<"recipe_steps">): StoredStep {
  return {
    id: r.id,
    kind: r.kind as StepKind,
    meta: r.meta,
    label: r.label,
    note: r.note ?? undefined,
    extra: r.is_extra
      ? { object: r.extra_object === "chocolate" ? "chocolate" : undefined }
      : undefined,
    atS: r.at_s ?? undefined,
    cup: (r.cup as RecipeStep["cup"] | null) ?? undefined,
  };
}

/** A grind setting as stored; null: pre-ground. */
function toGrind(v: number | null): number | null {
  return v === null ? null : Number(v);
}

function toRecipe(r: RecipeRow, steps: Tables<"recipe_steps">[] = []): Recipe {
  const numbers = {
    grind: toGrind(r.grind),
    doseG: Number(r.dose_g),
    yieldG: Number(r.yield_g),
    timeS: r.time_s,
  };
  return {
    id: r.id,
    num: r.num,
    coffeeId: r.coffee_id,
    title: r.title ?? undefined,
    author: r.author_name,
    machine: r.machine,
    grinder: r.grinder,
    grind: toGrind(r.grind),
    doseG: Number(r.dose_g),
    yieldG: Number(r.yield_g),
    timeS: r.time_s,
    preinfusionS: r.preinfusion_s,
    withMilk: r.with_milk,
    steps: [...steps]
      .sort((a, b) => a.position - b.position)
      .map((s) => wordStep(toStoredStep(s), numbers)),
  };
}

function toScale(v: unknown): GrindScale | undefined {
  const s = v as Partial<GrindScale> | null;
  return s &&
    typeof s.min === "number" &&
    typeof s.max === "number" &&
    typeof s.majorEvery === "number"
    ? { min: s.min, max: s.max, majorEvery: s.majorEvery }
    : undefined;
}

function toEquipment(r: Tables<"equipment">): Equipment {
  return {
    id: r.id,
    type: r.type,
    brand: r.brand ?? undefined,
    model: r.model,
    shelfSlot: r.shelf_slot,
    grindScale: toScale(r.grind_scale),
  };
}

// ── Reads ─────────────────────────────────────────────────────────────────────

/** The user's coffees, each with their grind setting (the dial orders them: lib/dial.ts). */
export async function getCollection(): Promise<CollectionItem[]> {
  "use cache: private";
  cacheTag(TAGS.collection);
  cacheLife({ stale: 300 });

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("user_coffees")
    .select(`num, short_code, grind, coffee:coffees(${COFFEE_COLUMNS})`);
  if (error) throw error;

  return data
    .filter((d) => d.coffee)
    .map((d) => ({
      coffee: toCoffee(d.coffee!),
      entry: {
        coffeeId: d.coffee!.id,
        num: d.num,
        shortCode: d.short_code,
        grind: toGrind(d.grind),
      },
    }));
}

/** Coffee shown first on the dial: the most recently added for now. */
export async function getLastCoffeeId(): Promise<string> {
  "use cache: private";
  cacheTag(TAGS.collection);
  cacheLife({ stale: 300 });

  const supabase = await createClient();
  const { data } = await supabase
    .from("user_coffees")
    .select("coffee_id")
    .order("added_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.coffee_id ?? "";
}

/** Ratings and brews of these recipes, as totals (recipe_stats: nobody reads who gave what). */
async function statsOf(supabase: Client, ids: string[]): Promise<Map<string, RecipeStats>> {
  if (!ids.length) return new Map();
  const { data, error } = await supabase.rpc("recipe_stats", { p_recipe_ids: ids });
  if (error) throw error;
  return new Map(
    data.map((s) => [
      s.recipe_id,
      {
        // numeric: null before any rating.
        rating: s.rating === null ? null : Number(s.rating),
        ratings: s.ratings,
        brews: s.brews,
      },
    ]),
  );
}

export interface RecipeDetail {
  recipe: Recipe;
  coffee: Coffee;
  /** Written by me (then nobody rates it from my account). */
  mine: boolean;
  published: boolean;
  /** My rating of it, 1 to 5, if I gave one. */
  myRating: number | null;
  /** Its steps as stored, in order (the editor reopens mine as written). */
  stored: StoredStep[];
}

/** A recipe with its steps and its coffee, and how I stand to it (mine, my rating). */
export async function getRecipe(id: string): Promise<RecipeDetail | null> {
  "use cache: private";
  cacheTag(TAGS.recipes, `recipe:${id}`);
  cacheLife({ stale: 300 });

  if (!UUID.test(id)) return null;
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub ?? "";
  const { data, error } = await supabase
    .from("recipes")
    .select(
      `${RECIPE_COLUMNS}, author_id, published_at, steps:recipe_steps(*), coffee:coffees(${COFFEE_COLUMNS})`,
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data?.coffee) return null;

  // RLS: only my own rating is readable.
  const rating = await supabase
    .from("recipe_ratings")
    .select("stars")
    .eq("recipe_id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (rating.error) throw rating.error;

  return {
    recipe: toRecipe(data, data.steps),
    coffee: toCoffee(data.coffee),
    mine: data.author_id === userId,
    published: Boolean(data.published_at),
    myRating: rating.data?.stars ?? null,
    stored: [...data.steps].sort((a, b) => a.position - b.position).map(toStoredStep),
  };
}

export async function getProfile(): Promise<Profile> {
  "use cache: private";
  cacheTag(TAGS.profile, TAGS.collection, TAGS.recipes);
  cacheLife({ stale: 300 });

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub ?? "";
  const provider = (claims?.claims?.app_metadata as { provider?: string } | undefined)?.provider;

  const [profile, coffees, recipes] = await Promise.all([
    supabase.from("profiles").select("first_name").eq("id", userId).maybeSingle(),
    supabase.from("user_coffees").select("*", { count: "exact", head: true }),
    supabase.from("recipes").select("*", { count: "exact", head: true }).eq("author_id", userId),
  ]);

  return {
    firstName: profile.data?.first_name ?? "",
    authProvider: provider && provider !== "email" ? t.profile.viaSso : t.profile.viaEmail,
    coffeesCount: coffees.count ?? 0,
    recipesCount: recipes.count ?? 0,
    units: "g",
    lang: LOCALE.toUpperCase(),
  };
}

export async function getEquipment(): Promise<Equipment[]> {
  "use cache: private";
  cacheTag(TAGS.equipment);
  cacheLife({ stale: 300 });

  const supabase = await createClient();
  const { data, error } = await supabase.from("equipment").select("*").order("shelf_slot");
  if (error) throw error;
  return data.map(toEquipment);
}

/** The dial's scale: the active grinder's, else the first grinder's, else the mockup's 0–30. */
export async function getGrindScale(): Promise<GrindScale> {
  "use cache: private";
  cacheTag(TAGS.equipment, TAGS.profile);
  cacheLife({ stale: 300 });

  const supabase = await createClient();
  const [{ data: profile }, { data: grinders }] = await Promise.all([
    supabase.from("profiles").select("active_grinder_id").maybeSingle(),
    supabase.from("equipment").select("id, grind_scale").eq("type", "grinder").order("shelf_slot"),
  ]);
  const grinder =
    grinders?.find((g) => g.id === profile?.active_grinder_id) ?? grinders?.[0] ?? null;
  return toScale(grinder?.grind_scale) ?? { min: 0, max: 30, majorEvery: 5 };
}

/** Next N° for a coffee added to the collection. */
export async function getNextCoffeeNum(): Promise<number> {
  "use cache: private";
  cacheTag(TAGS.collection);
  cacheLife({ stale: 300 });

  const supabase = await createClient();
  const { data } = await supabase
    .from("user_coffees")
    .select("num")
    .order("num", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data?.num ?? 0) + 1;
}

export interface MyRecipe {
  recipe: Recipe;
  coffee: Coffee;
  published: boolean;
}

/** My recipes: the ones you wrote, published or private, newest first. */
export async function getMyRecipes(): Promise<MyRecipe[]> {
  "use cache: private";
  cacheTag(TAGS.recipes);
  cacheLife({ stale: 300 });

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub ?? "";
  const { data, error } = await supabase
    .from("recipes")
    .select(`${RECIPE_COLUMNS}, published_at, coffee:coffees(${COFFEE_COLUMNS})`)
    .eq("author_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data
    .filter((r) => r.coffee)
    .map((r) => ({
      recipe: toRecipe(r),
      coffee: toCoffee(r.coffee!),
      published: Boolean(r.published_at),
    }));
}

/** A recipe as a coffee's page lists it (see lib/ratings.ts for the orders). */
export interface ListedRecipe {
  recipe: Recipe;
  stats: RecipeStats;
  /** Written by me, drafts included. */
  mine: boolean;
  published: boolean;
  /** When it was published, else written (ISO). */
  date: string;
}

export interface CoffeeRecipes {
  coffee: Coffee;
  /** The coffee in my collection (N°, my grind), if it is there. */
  entry: CollectionEntry | null;
  /** Its published recipes and my drafts, unordered. */
  recipes: ListedRecipe[];
}

/** A coffee's recipes page: everyone's published recipes, and my drafts. */
export async function getCoffeeRecipes(coffeeId: string): Promise<CoffeeRecipes | null> {
  "use cache: private";
  cacheTag(TAGS.collection, TAGS.recipes, `coffee:${coffeeId}`);
  cacheLife({ stale: 300 });

  if (!UUID.test(coffeeId)) return null;
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub ?? "";
  const [coffee, entry, recipes] = await Promise.all([
    supabase.from("coffees").select(COFFEE_COLUMNS).eq("id", coffeeId).maybeSingle(),
    supabase
      .from("user_coffees")
      .select("num, short_code, grind")
      .eq("coffee_id", coffeeId)
      .maybeSingle(),
    // RLS: published recipes, and my own drafts.
    supabase
      .from("recipes")
      .select(`${RECIPE_COLUMNS}, author_id, published_at, created_at`)
      .eq("coffee_id", coffeeId)
      .order("num"),
  ]);
  if (coffee.error) throw coffee.error;
  if (recipes.error) throw recipes.error;
  if (!coffee.data) return null;

  const rows = recipes.data;
  const stats = await statsOf(
    supabase,
    rows.map((r) => r.id),
  );
  return {
    coffee: toCoffee(coffee.data),
    entry: entry.data
      ? {
          coffeeId,
          num: entry.data.num,
          shortCode: entry.data.short_code,
          grind: toGrind(entry.data.grind),
        }
      : null,
    recipes: rows.map((r) => ({
      recipe: toRecipe(r),
      stats: stats.get(r.id) ?? NO_STATS,
      mine: r.author_id === userId,
      published: Boolean(r.published_at),
      date: r.published_at ?? r.created_at,
    })),
  };
}

/** Whether photos are read for me (table capture_guests, which nobody can read). */
export async function isInvitedToCapture(): Promise<boolean> {
  "use cache: private";
  cacheTag(TAGS.profile);
  cacheLife({ stale: 300 });

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("capture_invited");
  if (error) console.error("[capture] invitation not checked:", error.message);
  return data === true;
}
