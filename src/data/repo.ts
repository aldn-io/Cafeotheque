/**
 * Data access used by the screens, backed by Supabase as the signed-in user (RLS applies).
 *
 * Each read is a `use cache: private` function: it reads the session cookie, keeps its result
 * per browser session, and lets Next prefetch authenticated screens (needed for the
 * view-transition morphs). Callers sit behind <Suspense>. Server Actions refresh with invalidate().
 */
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { LOCALE, t } from "@/i18n";
import { TAGS } from "@/lib/auth";
import { NO_KIT } from "@/lib/kit";
import { NO_STATS, type RecipeStats } from "@/lib/ratings";
import { wordStep, type StoredStep } from "@/lib/steps";
import type { Tables } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import type {
  CollectionEntry,
  Coffee,
  Equipment,
  GrindScale,
  Kit,
  Profile,
  Recipe,
  StepKind,
  RecipeStep,
  Tasting,
} from "./types";

export interface CollectionItem {
  coffee: Coffee;
  entry: CollectionEntry;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const RECIPE_COLUMNS =
  "id, num, title, author_name, machine, dose_g, yield_g, time_s, preinfusion_s, with_milk";
const COFFEE_COLUMNS = "id, name, region, country, roaster, roast, barcode, weight_g";
const ENTRY_COLUMNS = "coffee_id, num, short_code, grind, stars, roasted_on";

type RecipeRow = Pick<
  Tables<"recipes">,
  | "id"
  | "num"
  | "title"
  | "author_name"
  | "machine"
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

type EntryRow = Pick<
  Tables<"user_coffees">,
  "coffee_id" | "num" | "short_code" | "grind" | "stars" | "roasted_on"
>;

function toEntry(r: EntryRow): CollectionEntry {
  return {
    coffeeId: r.coffee_id,
    num: r.num,
    shortCode: r.short_code,
    grind: toGrind(r.grind),
    stars: r.stars,
    roastedOn: r.roasted_on,
  };
}

/** The database checks the words (supabase/migrations: tastings). */
function toTasting(r: Tables<"tastings">): Tasting {
  return {
    id: r.id,
    coffeeId: r.coffee_id,
    brewedOn: r.brewed_on,
    verdict: r.verdict as Tasting["verdict"],
    grind: toGrind(r.grind),
    doseG: Number(r.dose_g),
    yieldG: r.yield_g === null ? null : Number(r.yield_g),
    timeS: r.time_s,
    taste: r.taste as Tasting["taste"],
    flow: r.flow as Tasting["flow"],
    puck: r.puck as Tasting["puck"],
    moisture: r.moisture as Tasting["moisture"],
    note: r.note,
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
    doseG: Number(r.dose_g),
    yieldG: Number(r.yield_g),
    timeS: r.time_s,
  };
  return {
    id: r.id,
    num: r.num,
    title: r.title ?? undefined,
    author: r.author_name,
    machine: r.machine,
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
    .select(`${ENTRY_COLUMNS}, coffee:coffees(${COFFEE_COLUMNS})`);
  if (error) throw error;

  return data
    .filter((d) => d.coffee)
    .map((d) => ({ coffee: toCoffee(d.coffee!), entry: toEntry(d) }));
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
        rating: s.rating === null ? null : Number(s.rating),
        ratings: s.ratings,
        brews: s.brews,
      },
    ]),
  );
}

export interface RecipeDetail {
  recipe: Recipe;
  /** Written by me (then nobody rates it from my account). */
  mine: boolean;
  published: boolean;
  /** My rating of it, 1 to 5, if I gave one. */
  myRating: number | null;
  /** Its steps as stored, in order (the editor reopens mine as written). */
  stored: StoredStep[];
}

/** A recipe with its steps, and how I stand to it (mine, my rating). */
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
    .select(`${RECIPE_COLUMNS}, author_id, published_at, steps:recipe_steps(*)`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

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

  const [profile, coffees, recipes, listed] = await Promise.all([
    supabase.from("profiles").select("first_name").eq("id", userId).maybeSingle(),
    supabase.from("user_coffees").select("*", { count: "exact", head: true }),
    supabase.from("recipes").select("*", { count: "exact", head: true }).eq("author_id", userId),
    // RLS: everyone's published ones, and mine.
    supabase.from("recipes").select("*", { count: "exact", head: true }),
  ]);

  return {
    firstName: profile.data?.first_name ?? "",
    authProvider: provider && provider !== "email" ? t.profile.viaSso : t.profile.viaEmail,
    coffeesCount: coffees.count ?? 0,
    recipesCount: recipes.count ?? 0,
    listedCount: listed.count ?? 0,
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

/** A recipe as the recipes page lists it (see lib/ratings.ts for the orders). */
export interface ListedRecipe {
  recipe: Recipe;
  stats: RecipeStats;
  /** Written by me, drafts included. */
  mine: boolean;
  published: boolean;
  /** When it was published, else written (ISO). */
  date: string;
}

/** Everyone's published recipes, and the ones I kept for me, unordered. */
export async function getRecipes(): Promise<ListedRecipe[]> {
  "use cache: private";
  cacheTag(TAGS.recipes);
  cacheLife({ stale: 300 });

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub ?? "";
  // RLS: published recipes, and my own drafts.
  const { data, error } = await supabase
    .from("recipes")
    .select(`${RECIPE_COLUMNS}, author_id, published_at, created_at`)
    .order("num");
  if (error) throw error;

  const stats = await statsOf(
    supabase,
    data.map((r) => r.id),
  );
  return data.map((r) => ({
    recipe: toRecipe(r),
    stats: stats.get(r.id) ?? NO_STATS,
    mine: r.author_id === userId,
    published: Boolean(r.published_at),
    date: r.published_at ?? r.created_at,
  }));
}

/** Past cups the advice looks at; a coffee's page lists all of its own. */
const RECENT = 60;

/** My latest cups, of every coffee, latest first. */
export async function getRecentTastings(): Promise<Tasting[]> {
  "use cache: private";
  cacheTag(TAGS.tastings);
  cacheLife({ stale: 300 });

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tastings")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(RECENT);
  if (error) throw error;
  return data.map(toTasting);
}

export interface Journal {
  coffee: Coffee;
  entry: CollectionEntry;
  /** Its cups, latest first. */
  tastings: Tasting[];
}

/** A coffee of mine and the cups I noted; null when it is not on my dial. */
export async function getJournal(coffeeId: string): Promise<Journal | null> {
  "use cache: private";
  cacheTag(TAGS.collection, TAGS.tastings, `coffee:${coffeeId}`);
  cacheLife({ stale: 300 });

  if (!UUID.test(coffeeId)) return null;
  const supabase = await createClient();
  // RLS: my own rows only.
  const [mine, tastings] = await Promise.all([
    supabase
      .from("user_coffees")
      .select(`${ENTRY_COLUMNS}, coffee:coffees(${COFFEE_COLUMNS})`)
      .eq("coffee_id", coffeeId)
      .maybeSingle(),
    supabase
      .from("tastings")
      .select("*")
      .eq("coffee_id", coffeeId)
      .order("created_at", { ascending: false }),
  ]);
  if (mine.error) throw mine.error;
  if (tastings.error) throw tastings.error;
  if (!mine.data?.coffee) return null;
  return {
    coffee: toCoffee(mine.data.coffee),
    entry: toEntry(mine.data),
    tastings: tastings.data.map(toTasting),
  };
}

export interface TastingDetail {
  tasting: Tasting;
  /** The cups before it, of every coffee, latest first: what its advice goes by. */
  earlier: Tasting[];
  /** The last one noted of its coffee: its advice is the one to try. */
  latest: boolean;
}

/** One of my cups, and those before it. */
export async function getTasting(id: string): Promise<TastingDetail | null> {
  "use cache: private";
  cacheTag(TAGS.tastings);
  cacheLife({ stale: 300 });

  if (!UUID.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("tastings").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) return null;

  const [earlier, later] = await Promise.all([
    supabase
      .from("tastings")
      .select("*")
      .lt("created_at", data.created_at)
      .order("created_at", { ascending: false })
      .limit(RECENT),
    supabase
      .from("tastings")
      .select("id", { count: "exact", head: true })
      .eq("coffee_id", data.coffee_id)
      .gt("created_at", data.created_at),
  ]);
  if (earlier.error) throw earlier.error;
  if (later.error) throw later.error;
  return {
    tasting: toTasting(data),
    earlier: earlier.data.map(toTasting),
    latest: !later.count,
  };
}

/** My small tools and basket; nothing answered yet: all null. */
export async function getKit(): Promise<Kit> {
  "use cache: private";
  cacheTag(TAGS.kit);
  cacheLife({ stale: 300 });

  const supabase = await createClient();
  const { data, error } = await supabase.from("kits").select("*").maybeSingle();
  if (error) throw error;
  if (!data) return NO_KIT;
  return {
    wdt: data.wdt,
    leveler: data.leveler,
    puckScreen: data.puck_screen,
    basketMm: data.basket_mm,
    basketSize: data.basket_size as Kit["basketSize"],
    basketG: data.basket_g === null ? null : Number(data.basket_g),
    basketWall: data.basket_wall as Kit["basketWall"],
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
