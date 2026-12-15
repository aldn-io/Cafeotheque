import { expect, test } from "@playwright/test";
import { coffeeId, recipeId } from "../scripts/seed-ids";
import { admin, newAccount, sessionFor } from "./accounts";
import { GUJI, GUJI_COFFEE } from "./routes";
import { plural, t } from "./text";

/**
 * Ratings (1 to 5, someone else's published recipes, given at the end of guided mode) and brews
 * (guided mode finished), and the orders they give a coffee's recipes. Seed (scripts/seed.ts): on
 * Guji, Antonin rated Camille's guji-2 (5) and guji-3 (4) and brewed guji-3 and guji-4; Camille
 * rated and brewed cerrado-1.
 */

const href = (id: string) => `/recipe/${recipeId(id)}`;

test.describe("as Antonin", () => {
  test("a coffee's recipes go newest, most brewed or best rated first, or only mine", async ({
    page,
  }) => {
    await page.goto(GUJI_COFFEE);
    const list = page.getByRole("region", { name: t.coffee.list });
    const sort = list.getByRole("group", { name: t.coffee.sort });
    const links = list.getByRole("link");
    const order = async (ids: string[]) => {
      for (const [i, id] of ids.entries())
        await expect(links.nth(i)).toHaveAttribute("href", href(id));
    };

    await expect(sort.getByRole("button", { name: t.coffee.orders.recent })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await order(["guji-4", "guji-3", "guji-2", "guji-1"]);

    await sort.getByRole("button", { name: t.coffee.orders.popular }).click();
    await order(["guji-3", "guji-4", "guji-2", "guji-1"]);
    await expect(links.first()).toContainText(plural(t.rating.brews, 1));

    await sort.getByRole("button", { name: t.coffee.orders.rated }).click();
    await order(["guji-2", "guji-3", "guji-4", "guji-1"]);
    await expect(links.first()).toContainText(plural(t.rating.ratings, 1));

    await sort.getByRole("button", { name: t.coffee.orders.mine }).click();
    await expect(links).toHaveCount(1);
    await order(["guji-1"]);
  });

  test("my own recipe has no marks to rate it with", async ({ page }) => {
    await page.goto(GUJI);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("radio")).toHaveCount(0);
  });

  test("a recipe I rated shows my rating at the end of guided mode", async ({ page }) => {
    await page.goto(href("guji-2"));
    const marks = page.getByRole("group", { name: t.rating.yours });
    await expect(marks.getByRole("radio", { name: plural(t.rating.mark, 5) })).toBeChecked();
  });
});

test.describe("as someone new", () => {
  // Made once per worker: rates and brews Antonin's cerrado-1, never a Guji recipe (the orders
  // above stay as seeded while browser projects run side by side).
  let inès: Promise<{ id: string; state: Awaited<ReturnType<typeof sessionFor>> }> | undefined;
  test.use({
    storageState: async ({ browser, baseURL }, provide) => {
      inès ??= newAccount("rate", "Inès").then(async ({ id, email }) => ({
        id,
        state: await sessionFor(browser, baseURL!, email),
      }));
      await provide((await inès).state);
    },
  });

  test("rates at the end of guided mode, which counts a brew", async ({ page }) => {
    const recipe = href("cerrado-1");
    await page.goto(recipe);
    const ask = page.getByRole("group", { name: t.rating.rate });
    await ask.getByRole("radio", { name: plural(t.rating.mark, 4) }).click();
    const mine = page.getByRole("group", { name: t.rating.yours });
    await expect(mine.getByRole("radio", { name: plural(t.rating.mark, 4) })).toBeChecked();

    // « Terminer » goes straight back to the coffee's recipes; the brew is saved meanwhile.
    const saved = page.waitForResponse(
      (r) => r.request().method() === "POST" && "next-action" in r.request().headers(),
    );
    await page.getByRole("button", { name: t.play.finish }).click();
    await expect(page).toHaveURL(new RegExp(`/coffee/${coffeeId("cerrado")}$`));
    const { id } = await inès!;
    await expect
      .poll(async () => {
        const [brews, ratings] = await Promise.all([
          admin().from("recipe_brews").select("recipe_id").eq("user_id", id),
          admin().from("recipe_ratings").select("recipe_id, stars").eq("user_id", id),
        ]);
        return { brews: brews.data, ratings: ratings.data };
      })
      .toEqual({
        brews: [{ recipe_id: recipeId("cerrado-1") }],
        ratings: [{ recipe_id: recipeId("cerrado-1"), stars: 4 }],
      });

    // Its answer refreshes the list, which WebKit counts as a navigation: one that would cut
    // short a page.goto started meanwhile.
    await saved;
    await expect(() => page.goto(recipe)).toPass();
    await expect(mine.getByRole("radio", { name: plural(t.rating.mark, 4) })).toBeChecked();
  });
});
