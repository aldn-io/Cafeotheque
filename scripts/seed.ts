/**
 * Local demo data: the mockup's coffees and recipes, two users.
 *   npm run db:seed        (needs `npx supabase start` and .env.local)
 *
 * - Antonin: the mockup's collection (4 coffees), machine + grinder, 4 recipes, stars and cups in
 *   the journals of Guji and Huila.
 * - Camille: Guji in her collection, her own grinder, 3 other recipes.
 * Idempotent: rows have fixed ids and are upserted; only the two seed users are touched.
 */
import { createClient } from "@supabase/supabase-js";
import data from "../src/data/fixtures.json" with { type: "json" };
import type { StoredRecipe } from "../src/data/fixtures.ts";
import type { CollectionEntry, Coffee, Equipment } from "../src/data/types.ts";
import type { Database, Json } from "../src/lib/supabase/database.types.ts";
import { coffeeId, recipeId, SEED_USERS, seedId, tastingId, type SeedUser } from "./seed-ids.ts";

/** Demo content (src/data/fixtures.json), as stored: generated steps by kind only. */
const fx = {
  equipment: data.equipment as Equipment[],
  coffees: data.coffees as Coffee[],
  collection: data.collection as CollectionEntry[],
  recipes: data.recipes as StoredRecipe[],
};

const url = process.env.SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret)
  throw new Error("Run with --env-file=.env.local (SUPABASE_URL, SUPABASE_SECRET_KEY)");
if (!/127\.0\.0\.1|localhost/.test(url))
  throw new Error(`Refusing to seed a non-local database: ${url}`);

const db = createClient<Database>(url, secret, { auth: { persistSession: false } });

/** Unwraps a Supabase response: throws on error, returns the success data. */
function check<R extends { data: unknown; error: unknown }>(
  r: R,
  what: string,
): NonNullable<Extract<R, { error: null }>["data"]> {
  if (r.error) throw new Error(`${what}: ${JSON.stringify(r.error)}`);
  return r.data as NonNullable<Extract<R, { error: null }>["data"]>;
}

async function ensureUser(key: SeedUser): Promise<string> {
  const { email, firstName } = SEED_USERS[key];
  const list = check(await db.auth.admin.listUsers({ perPage: 1000 }), "list users");
  const found = list.users.find((u) => u.email === email);
  const id =
    found?.id ??
    check(
      await db.auth.admin.createUser({
        email,
        email_confirm: true,
        user_metadata: { given_name: firstName },
      }),
      `create ${email}`,
    ).user.id;
  check(await db.from("profiles").update({ first_name: firstName }).eq("id", id), "profile");
  return id;
}

/** Fixture recipes and who wrote them. */
const AUTHORS: Record<string, SeedUser> = {
  "guji-1": "antonin",
  "cerrado-1": "antonin",
  "huila-1": "antonin",
  "nyeri-1": "antonin",
  "guji-2": "camille",
  "guji-3": "camille",
  "guji-4": "camille",
};

async function main() {
  const users = {
    antonin: await ensureUser("antonin"),
    camille: await ensureUser("camille"),
  };

  // Fresh Gemini-call quota for every demo user (take_capture_call: 20 per day).
  check(
    await db.from("capture_calls").delete().in("user_id", Object.values(users)),
    "reset capture quota",
  );

  // Photos are read for the demo and test accounts. The invitations tests gave go.
  check(await db.from("capture_guests").delete().like("who", "e2e-%"), "clean guests");
  check(
    await db
      .from("capture_guests")
      .upsert({ who: "@cafeotheque.test" }, { ignoreDuplicates: true }),
    "guests",
  );

  // Equipment: Antonin's from the mockup; Camille gets her own grinder (private to her).
  const equipment = [
    ...fx.equipment.map((e) => ({
      id: seedId(`equipment:antonin:${e.shelfSlot}`),
      user_id: users.antonin,
      type: e.type,
      brand: e.brand ?? null,
      model: e.model,
      shelf_slot: e.shelfSlot,
      grind_scale: (e.grindScale ?? null) as Json,
    })),
    {
      id: seedId("equipment:camille:1"),
      user_id: users.camille,
      type: "grinder" as const,
      brand: "Comandante",
      model: "C40",
      shelf_slot: 1,
      grind_scale: { min: 0, max: 40, majorEvery: 5 },
    },
  ];
  check(
    await db
      .from("profiles")
      .update({ active_grinder_id: null })
      .in("id", [users.antonin, users.camille]),
    "reset active grinders",
  );
  check(
    await db
      .from("equipment")
      .delete()
      .in("user_id", [users.antonin, users.camille])
      .not("id", "in", `(${equipment.map((e) => e.id).join(",")})`),
    "clean equipment",
  );
  check(await db.from("equipment").upsert(equipment), "equipment");
  check(
    await db
      .from("profiles")
      .update({ active_grinder_id: seedId("equipment:antonin:2") })
      .eq("id", users.antonin),
    "active grinder (antonin)",
  );
  check(
    await db
      .from("profiles")
      .update({ active_grinder_id: seedId("equipment:camille:1") })
      .eq("id", users.camille),
    "active grinder (camille)",
  );

  // Shared coffees, added by Antonin.
  check(
    await db.from("coffees").upsert(
      fx.coffees.map((c) => ({
        id: coffeeId(c.id),
        name: c.name,
        region: c.region,
        country: c.country,
        roaster: c.roaster,
        roast: c.roast,
        created_by: users.antonin,
      })),
    ),
    "coffees",
  );

  // Antonin and Camille keep exactly the seeded rows: anything added by hand or by a test goes.
  const seeded = [users.antonin, users.camille];
  const seedCoffees = `(${fx.coffees.map((c) => coffeeId(c.id)).join(",")})`;
  check(
    await db
      .from("user_coffees")
      .delete()
      .in("user_id", seeded)
      .not("coffee_id", "in", seedCoffees),
    "clean collections",
  );
  check(
    await db.from("coffees").delete().in("created_by", seeded).not("id", "in", seedCoffees),
    "clean coffees",
  );

  // Clean slate for what tests create: recipes published by the seed users, e2e sign-up users.
  const seedRecipes = fx.recipes.map((r) => recipeId(r.id));
  check(
    await db
      .from("recipes")
      .delete()
      .in("author_id", [users.antonin, users.camille])
      .not("id", "in", `(${seedRecipes.join(",")})`),
    "clean test recipes",
  );
  const all = check(await db.auth.admin.listUsers({ perPage: 1000 }), "list users");
  for (const u of all.users.filter((u) =>
    /^e2e-.*@(cafeotheque|elsewhere)\.test$/.test(u.email ?? ""),
  )) {
    // Their coffees would outlive them in the shared base (created_by is set null): go first.
    check(await db.from("coffees").delete().eq("created_by", u.id), `coffees of ${u.email}`);
    check(await db.auth.admin.deleteUser(u.id), `delete ${u.email}`);
  }

  // Recipes in fixture order, so the first N° match the mockup (triggers number and sign them).
  // Published a minute apart, in that order: "most recent" lists them backwards.
  for (const [i, r] of fx.recipes.entries()) {
    const id = recipeId(r.id);
    check(
      await db.from("recipes").upsert({
        id,
        author_id: users[AUTHORS[r.id] ?? "antonin"],
        title: r.title ?? null,
        machine: r.machine,
        dose_g: r.doseG,
        yield_g: r.yieldG,
        time_s: r.timeS,
        preinfusion_s: r.preinfusionS,
        with_milk: r.withMilk ?? false,
        published_at: new Date(Date.now() - (fx.recipes.length - i) * 60_000).toISOString(),
      }),
      `recipe ${r.id}`,
    );
    check(await db.from("recipe_steps").delete().eq("recipe_id", id), "clear steps");
    check(
      await db.from("recipe_steps").insert(
        r.steps.map((s, position) => ({
          recipe_id: id,
          position,
          kind: s.kind,
          meta: s.meta ?? "",
          label: s.label ?? null,
          note: s.note ?? null,
          is_extra: Boolean(s.extra),
          extra_object: s.extra?.object ?? null,
          at_s: s.atS ?? null,
        })),
      ),
      `steps ${r.id}`,
    );
  }

  // Ratings and brews, so the list's orders differ. Antonin rated Camille's Allongé
  // (5) and Ristretto (4), and brewed the Ristretto and the Cortado: most brewed is the
  // Ristretto, best rated the Allongé. Nobody rates guji-1 (the Detail mockup shows none).
  const seedUsers = [users.antonin, users.camille];
  check(await db.from("recipe_ratings").delete().in("user_id", seedUsers), "clean ratings");
  check(await db.from("recipe_brews").delete().in("user_id", seedUsers), "clean brews");
  check(
    await db.from("recipe_ratings").insert([
      { recipe_id: recipeId("guji-2"), user_id: users.antonin, stars: 5 },
      { recipe_id: recipeId("guji-3"), user_id: users.antonin, stars: 4 },
      { recipe_id: recipeId("cerrado-1"), user_id: users.camille, stars: 4 },
    ]),
    "ratings",
  );
  check(
    await db.from("recipe_brews").insert([
      { recipe_id: recipeId("guji-3"), user_id: users.antonin },
      { recipe_id: recipeId("guji-4"), user_id: users.antonin },
      { recipe_id: recipeId("cerrado-1"), user_id: users.camille },
    ]),
    "brews",
  );

  // Collections.
  check(
    await db.from("user_coffees").upsert(
      [
        ...fx.collection.map((e) => ({
          user_id: users.antonin,
          coffee_id: coffeeId(e.coffeeId),
          num: e.num,
          short_code: e.shortCode,
          grind: e.grind,
          stars: e.stars,
          roasted_on: e.roastedOn,
          // N° 01 (Guji) most recent, so the dial opens on it as in the mockup.
          added_at: new Date(Date.now() - e.num * 60_000).toISOString(),
        })),
        {
          user_id: users.camille,
          coffee_id: coffeeId("guji"),
          num: 1,
          short_code: "GU",
          grind: 15, // her grinder, Guji as she writes it (guji-2)
          stars: null,
          roasted_on: null,
          // A bulk upsert sends every column for every row: no default would apply.
          added_at: new Date().toISOString(),
        },
      ],
      { onConflict: "user_id,coffee_id" },
    ),
    "collections",
  );

  // Antonin's journals: exactly these cups. Nobody has said anything of their small tools yet.
  check(await db.from("tastings").delete().in("user_id", seeded), "clean tastings");
  check(await db.from("kits").delete().in("user_id", seeded), "clean kits");
  check(
    await db.from("tastings").insert(
      data.tastings.map((c) => {
        const at = new Date(Date.now() - c.daysAgo * 86_400_000 - 60_000).toISOString();
        return {
          id: tastingId(c.id),
          user_id: users.antonin,
          coffee_id: coffeeId(c.coffeeId),
          brewed_on: at.slice(0, 10),
          created_at: at,
          verdict: c.verdict,
          grind: c.grind,
          dose_g: c.doseG,
          yield_g: c.yieldG,
          time_s: c.timeS,
          taste: c.taste,
          flow: c.flow,
          puck: c.puck,
          moisture: c.moisture,
          note: c.note,
        };
      }),
    ),
    "tastings",
  );

  console.log(
    `Seeded: ${Object.entries(SEED_USERS)
      .map(([, u]) => u.email)
      .join(", ")}`,
  );
}

await main();
