import { expect, test, type Browser, type Page } from "@playwright/test";
import { coffeeId } from "../scripts/seed-ids";
import { admin, newAccount, sessionFor } from "./accounts";
import { AS_CAMILLE } from "./routes";
import { grams } from "../src/lib/format";
import { fill, t } from "./text";

/** Each test runs as a new account, so the seed users' data stays as the other tests expect. */

const NYERI = coffeeId("nyeri");
const CERRADO = coffeeId("cerrado");

async function owner(browser: Browser, baseURL: string, coffees: string[]) {
  const account = await newAccount("owner", "Lou");
  const db = admin();
  for (const [i, id] of coffees.entries()) {
    const { error } = await db
      .from("user_coffees")
      .insert({ user_id: account.id, coffee_id: id, num: i + 1, short_code: "LO", grind: 14 });
    if (error) throw error;
  }
  const context = await browser.newContext({
    storageState: await sessionFor(browser, baseURL, account.email),
  });
  return { ...account, page: await context.newPage() };
}

const mine = (authorId: string) =>
  admin().from("recipes").select("title, published_at").eq("author_id", authorId);

/** A title only this account uses: every project and retry writes on the same coffees. */
const titled = (words: string, account: { id: string }) => `${words} ${account.id.slice(0, 6)}`;

/** Writes a recipe for a coffee from its recipes page; `share` is the button pressed. */
async function write(page: Page, coffee: string, title: string, share: string) {
  await page.goto(`/coffee/${coffee}/write`);
  await page.getByLabel(t.edit.titleLabel).fill(title);
  await page.getByRole("button", { name: share }).click();
  await expect(page).toHaveURL(new RegExp(`/coffee/${coffee}$`));
}

test("a recipe kept for me: nobody else sees it; published later, it changes in place", async ({
  browser,
  baseURL,
}) => {
  const lou = await owner(browser, baseURL!, [NYERI]);
  const { page } = lou;
  const kept = titled("Ma version", lou);
  const published = `${kept} publiée`;
  await write(page, NYERI, kept, t.edit.keep);

  // Among mine, tagged private; nowhere in the recent ones, which are everyone's.
  const list = page.getByRole("region", { name: t.coffee.list });
  await expect(list.getByText(kept, { exact: true })).toHaveCount(0);
  await list.getByRole("button", { name: t.coffee.orders.mine }).click();
  const row = list.getByRole("link", { name: kept });
  await expect(row).toContainText(t.common.private);
  await expect
    .poll(async () => (await mine(lou.id)).data)
    .toEqual([{ title: kept, published_at: null }]);

  // Camille does not see it.
  const camille = await browser.newContext(AS_CAMILLE);
  const other = await camille.newPage();
  await other.goto(`/coffee/${NYERI}`);
  await expect(other.getByRole("region", { name: t.coffee.list })).toBeVisible();
  await expect(other.getByText(kept, { exact: true })).toHaveCount(0);
  await camille.close();

  // Mine opens in the editor as I wrote it, and is published from there: still one recipe.
  await row.click();
  await page.getByRole("link", { name: t.recipe.edit }).click();
  await expect(page.getByRole("heading", { name: t.edit.headingMine })).toBeVisible();
  await expect(page.getByLabel(t.edit.titleLabel)).toHaveValue(kept);
  await page.getByLabel(t.edit.titleLabel).fill(published);
  await page.getByRole("button", { name: t.edit.publish }).click();
  await expect(page).toHaveURL(new RegExp(`/coffee/${NYERI}$`));
  await expect(list.getByRole("link", { name: published })).toBeVisible();
  await expect
    .poll(async () => (await mine(lou.id)).data?.map((r) => [r.title, Boolean(r.published_at)]))
    .toEqual([[published, true]]);

  // Published, it stays so: its editor only saves it.
  await list.getByRole("link", { name: published }).click();
  await page.getByRole("link", { name: t.recipe.edit }).click();
  await expect(page.getByRole("button", { name: t.edit.save })).toBeVisible();
  await expect(page.getByRole("button", { name: t.edit.keep })).toHaveCount(0);
});

test("deleting my recipe: asked first, then gone", async ({ browser, baseURL }) => {
  const lou = await owner(browser, baseURL!, [NYERI]);
  const { page } = lou;
  const title = titled("À jeter", lou);
  await write(page, NYERI, title, t.edit.publish);

  const list = page.getByRole("region", { name: t.coffee.list });
  await list.getByRole("link", { name: title }).click();
  await page.getByRole("link", { name: t.recipe.edit }).click();

  // Asked first: cancelling leaves it.
  await page.getByRole("button", { name: t.edit.delete }).click();
  await expect(page.getByText(t.edit.deleteAsk)).toBeVisible();
  await page.getByRole("button", { name: t.common.cancel }).click();
  await expect(page.getByText(t.edit.deleteAsk)).toBeHidden();
  await expect(page.getByRole("button", { name: t.edit.delete })).toBeFocused();

  await page.getByRole("button", { name: t.edit.delete }).click();
  await page.getByRole("button", { name: t.edit.deleteConfirm, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/coffee/${NYERI}$`));
  await expect(list.getByRole("link", { name: title })).toHaveCount(0);
  await expect.poll(async () => (await mine(lou.id)).data).toEqual([]);
});

test("removing a coffee from my dial: my published recipes stay, those kept for me go", async ({
  browser,
  baseURL,
}) => {
  const lou = await owner(browser, baseURL!, [NYERI, CERRADO]);
  const { page } = lou;
  await write(page, NYERI, "Pour tous", t.edit.publish);
  await write(page, NYERI, "Pour moi", t.edit.keep);

  await page.getByRole("button", { name: t.coffee.remove }).click();
  await expect(page.getByText(fill(t.coffee.removeAsk, { coffee: "Nyeri" }))).toBeVisible();
  await page.getByRole("button", { name: t.coffee.removeConfirm, exact: true }).click();

  // Back on the dial, without it.
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("h1").first()).toHaveText("Cerrado");
  await expect(
    page.getByRole("button", { name: fill(t.dial.marker, { code: "LO", name: "Nyeri" }) }),
  ).toHaveCount(0);

  const db = admin();
  const { data: dial } = await db.from("user_coffees").select("coffee_id").eq("user_id", lou.id);
  expect(dial).toEqual([{ coffee_id: CERRADO }]);
  await expect
    .poll(async () => (await mine(lou.id)).data?.map((r) => r.title))
    .toEqual(["Pour tous"]);
});

test("a second recipe for the same coffee starts from scratch; one not saved yet stays", async ({
  browser,
  baseURL,
}) => {
  const lou = await owner(browser, baseURL!, [NYERI]);
  const { page } = lou;
  const value = (field: string) =>
    page.getByRole("group", { name: field.toLocaleLowerCase() }).getByRole("status");
  const write = async () => {
    await page.getByRole("link", { name: t.coffee.write }).click();
    await expect(page).toHaveURL(/\/write$/);
  };
  const increase = (field: string) =>
    page.getByRole("button", { name: fill(t.edit.increase, { field: field.toLocaleLowerCase() }) });
  const dose = (n: number) => grams(n);

  await page.goto(`/coffee/${NYERI}`);
  await write();
  await increase(t.common.dose).click();
  await increase(t.common.grind).click();
  await expect(value(t.common.dose)).toHaveText(dose(19));

  // Left without saving: still there on the way back.
  await page.getByRole("link", { name: t.edit.cancel }).click();
  await expect(page).toHaveURL(new RegExp(`/coffee/${NYERI}$`));
  await write();
  await expect(value(t.common.dose)).toHaveText(dose(19));

  // Saved: the next one is new, at the grind the dial says by then.
  await page.getByRole("textbox", { name: t.edit.titleLabel }).fill(titled("Première", lou));
  await page.getByRole("button", { name: t.edit.keep }).click();
  await expect(page).toHaveURL(new RegExp(`/coffee/${NYERI}$`));
  await page.getByRole("link", { name: t.coffee.back }).click();
  await page.getByRole("button", { name: t.dial.coarser }).click();
  await page.getByRole("button", { name: t.dial.coarser }).click();
  await expect(page.getByRole("status", { name: t.common.grind })).toHaveText("15");
  await page.getByRole("link", { name: t.dial.recipes }).click();
  await expect(page.getByText(fill(t.coffee.grind, { grind: 15 }))).toBeVisible();
  await write();
  await expect(value(t.common.dose)).toHaveText(dose(18));
  await expect(value(t.common.grind)).toHaveText("15");
  await expect(page.getByRole("textbox", { name: t.edit.titleLabel })).toHaveValue("");
});

test("opening a coffee's recipes right after − or +: its grind is saved first", async ({
  browser,
  baseURL,
}) => {
  const { page } = await owner(browser, baseURL!, [NYERI]);
  const recipes = page.getByRole("link", { name: t.dial.recipes });
  const coarser = page.getByRole("button", { name: t.dial.coarser });
  const steps: string[] = [];
  let answer: "slow" | "none" = "none";
  await page.route("**/*", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    if (answer === "none") return route.abort();
    await new Promise((done) => setTimeout(done, 600));
    const response = await route.fetch();
    steps.push(`saved from ${new URL(page.url()).pathname}`);
    await route.fulfill({ response });
  });

  await page.goto("/");
  await coarser.click();
  await recipes.click();
  await expect(page.getByText(t.errors.grindNotSaved)).toBeVisible();
  await expect(page.getByRole("status", { name: t.common.grind })).toHaveText("14");
  await expect(page).toHaveURL(/\/$/);

  answer = "slow";
  await coarser.click();
  await coarser.click();
  await recipes.click();
  await expect(page).toHaveURL(new RegExp(`/coffee/${NYERI}$`));
  expect(steps).toEqual(["saved from /"]);
  await expect(page.getByText(fill(t.coffee.grind, { grind: 15 }))).toBeVisible();

  await page.getByRole("link", { name: t.coffee.back }).click();
  await recipes.click();
  await expect(page).toHaveURL(new RegExp(`/coffee/${NYERI}$`));
  expect(steps).toHaveLength(1);
});
