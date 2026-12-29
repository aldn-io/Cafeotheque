import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { coffeeId, recipeId, SEED_USERS } from "../scripts/seed-ids";
import { AS_CAMILLE, GUJI, GUJI_CUP } from "./routes";
import { fill, fixtures, matching, t } from "./text";

/**
 * Two accounts see each other's published recipes, never each other's equipment,
 * collection or journal.
 */

test.describe("as Camille", () => {
  test.use(AS_CAMILLE);

  test("reads Antonin's published recipe among her own", async ({ page }) => {
    await page.goto("/recipes");
    const list = page.getByRole("region", { name: t.recipes.list });
    const antonins = list.locator(`a[href="${GUJI}"]`);
    await expect(antonins).toContainText(fill(t.common.by, { author: "ANTONIN" }));
    const hers = list.locator(`a[href="/recipe/${recipeId("guji-2")}"]`);
    await expect(hers).toBeVisible();
    await expect(hers).not.toContainText("CAMILLE"); // mine are not signed

    await antonins.click();
    await expect(page).toHaveURL(new RegExp(`${GUJI}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      fill(t.play.heading, { name: "GUJI", num: "01" }),
    );
  });

  test("sees only her own shelf and collection", async ({ page }) => {
    await page.goto("/profile");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Camille");
    await expect(page.getByText("C40")).toBeVisible();
    await expect(page.getByText("Bambino Plus")).toHaveCount(0);

    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Guji");
    await expect(page.locator("[data-marker]:visible")).toHaveCount(1); // Antonin has 4

    await page.goto(GUJI_CUP); // one of his
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.screens.notFoundHeading);
  });

  test("publishes a recipe that Antonin then sees", async ({ page, browser }) => {
    // Unique per run: both browser projects (and retries) publish into the same database.
    const title = `Nyeri ${Date.now().toString(36)}`;
    await page.goto(`/recipe/${recipeId("nyeri-1")}/edit`);
    await page.getByLabel(t.edit.titleLabel).fill(title);
    await page.getByRole("button", { name: t.edit.addExtra }).click();
    await page.keyboard.type("A square of chocolate");
    await page.getByRole("button", { name: t.edit.publish }).click();

    // Back to the recipes, the new one among them; it opens in guided mode, with its 4 steps.
    await expect(page).toHaveURL(/\/recipes$/);
    await page.getByRole("link", { name: new RegExp(title) }).click();
    await expect(page).toHaveURL(/\/recipe\/[0-9a-f-]{36}$/);
    const heading = new RegExp(matching(t.play.heading).source.replace(".+?", title.toUpperCase()));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    await expect(page.getByText(fill(t.play.position, { current: 1, total: 4 }))).toBeVisible();

    const antonin = await browser.newContext({ storageState: "e2e/.auth/antonin.json" });
    const other = await antonin.newPage();
    await other.goto(new URL(page.url()).pathname);
    await expect(other.getByRole("heading", { level: 1 })).toHaveText(heading);
    await antonin.close();
  });
});

test.describe("row level security, straight against the API", () => {
  test("Camille cannot read or change what is Antonin's", async () => {
    const url = process.env.SUPABASE_URL!;
    const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false },
    });
    const { data: link, error: linkError } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email: SEED_USERS.camille.email,
    });
    if (linkError) throw linkError;
    const camille = createClient(url, process.env.SUPABASE_PUBLISHABLE_KEY!, {
      auth: { persistSession: false },
    });
    const { error: signInError } = await camille.auth.verifyOtp({
      type: "magiclink",
      token_hash: link.properties.hashed_token,
    });
    expect(signInError).toBeNull();

    const { data: equipment } = await camille.from("equipment").select("model");
    expect(equipment?.map((e) => e.model)).toEqual(["C40"]);

    const { data: collection } = await camille.from("user_coffees").select("short_code");
    expect(collection).toHaveLength(1);

    // Nor his cups, and she adds none to his journal.
    const { data: cups } = await camille.from("tastings").select("id");
    expect(cups).toEqual([]);
    const { data: antonin } = await admin
      .from("user_coffees")
      .select("user_id")
      .eq("coffee_id", coffeeId("nyeri"))
      .eq("short_code", "NY")
      .limit(1)
      .single();
    const { error: forged } = await camille.from("tastings").insert({
      user_id: antonin!.user_id,
      coffee_id: coffeeId("nyeri"),
      verdict: "bad",
      dose_g: 18,
      yield_g: 36,
      time_s: 28,
    });
    expect(forged?.code).toBe("42501");

    const { data: recipes } = await camille.from("recipes").select("id");
    expect(recipes?.map((r) => r.id)).toContain(recipeId("guji-1")); // published: shared

    // Antonin added the coffees: Camille cannot correct them (decision 9).
    const { data: changed } = await camille
      .from("coffees")
      .update({ roaster: "Pirate" })
      .eq("id", coffeeId("guji"))
      .select();
    expect(changed).toEqual([]);

    // Nor sign a recipe as someone else.
    const { data: signed } = await camille
      .from("recipes")
      .update({ author_name: "Antonin", title: "Stolen" })
      .eq("id", recipeId("guji-2")) // her own
      .select("author_name, title");
    expect(signed).toEqual([{ author_name: "Camille", title: "Stolen" }]);
    await camille
      .from("recipes")
      .update({ title: fixtures.recipes.find((r) => r.id === "guji-2")?.title })
      .eq("id", recipeId("guji-2"));

    // Signed-out visitors read nothing at all.
    const anon = createClient(url, process.env.SUPABASE_PUBLISHABLE_KEY!, {
      auth: { persistSession: false },
    });
    const { data: anonCoffees } = await anon.from("coffees").select("id");
    expect(anonCoffees ?? []).toEqual([]);
  });
});

test("Antonin's own screens are untouched by Camille's data", async ({ page }) => {
  await page.goto("/profile");
  await expect(page.getByText("Bambino Plus")).toBeVisible();
  await expect(page.getByText("C40")).toHaveCount(0);
  await page.goto("/recipes");
  const camilles = new RegExp(`${fill(t.common.by, { author: "CAMILLE" })}.*Allongé vanille`);
  await expect(page.getByRole("link", { name: camilles })).toBeVisible();
});
