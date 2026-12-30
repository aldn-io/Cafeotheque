import { expect, test, type Browser, type Page } from "@playwright/test";
import { coffeeId } from "../scripts/seed-ids";
import { formatGrams, formatGrind, millimetres } from "../src/lib/format";
import { admin, newAccount, sessionFor } from "./accounts";
import { fill, plural, t } from "./text";

/**
 * A coffee's journal: my stars, the cups I note, and what the app says to change after each. Each
 * test runs as a new account: a Bambino Plus (54 mm), a DF54 (0 to 30) and Nyeri at 14.
 */

const NYERI = coffeeId("nyeri");
const JOURNAL = `/coffee/${NYERI}`;

async function taster(browser: Browser, baseURL: string) {
  const account = await newAccount("taster", "Lou");
  const db = admin();
  const results = await Promise.all([
    db
      .from("user_coffees")
      .insert({ user_id: account.id, coffee_id: NYERI, num: 1, short_code: "NY", grind: 14 }),
    db.from("equipment").insert([
      {
        user_id: account.id,
        type: "machine",
        brand: "Sage",
        model: "Bambino Plus",
        shelf_slot: 1,
        grind_scale: null,
      },
      {
        user_id: account.id,
        type: "grinder",
        brand: null,
        model: "DF54 V4",
        shelf_slot: 2,
        grind_scale: { min: 0, max: 30, majorEvery: 5 },
      },
    ]),
  ]);
  for (const { error } of results) if (error) throw error;
  const context = await browser.newContext({
    storageState: await sessionFor(browser, baseURL, account.email),
  });
  return { ...account, page: await context.newPage() };
}

const pick = (page: Page, answer: string) =>
  page.getByRole("radio", { name: answer, exact: true }).check();
const field = (page: Page, label: string) =>
  page.getByRole("textbox", { name: label.toLocaleLowerCase(), exact: true });
const moreCoffee = (page: Page) =>
  page.getByRole("button", {
    name: fill(t.edit.increase, { field: t.common.dose.toLocaleLowerCase() }),
  });
/** Waits for the form to answer: typed before that, a value is shown but not taken in. */
const answers = (page: Page) =>
  expect(async () => {
    await moreCoffee(page).click();
    await expect(field(page, t.common.dose)).not.toHaveValue("18", { timeout: 500 });
  }).toPass();
const title = (page: Page) => page.getByRole("heading", { level: 1 });
const kitOf = async (id: string) =>
  (await admin().from("kits").select("wdt, basket_wall, basket_size").eq("user_id", id)).data;

test("a sour cup that ran fast: one question, then the dial goes finer", async ({
  browser,
  baseURL,
}) => {
  const { page, id } = await taster(browser, baseURL!);
  await page.goto(JOURNAL);
  await expect(page.getByText(t.journal.empty)).toBeVisible();
  await page.getByRole("link", { name: t.journal.write }).click();

  // Nothing said yet: nothing noted.
  await page.getByRole("button", { name: t.tasting.see }).click();
  await expect(page.getByText(t.errors.tastingIncomplete)).toBeVisible();

  await expect(field(page, t.common.grind)).toHaveValue("14");
  await expect(field(page, t.common.dose)).toHaveValue("18"); // a double 54 mm basket's
  await pick(page, t.tasting.verdicts.bad);
  await pick(page, t.tasting.tastes.sour);
  await field(page, t.common.time).fill("19");
  await page.getByRole("button", { name: t.tasting.see }).click();

  // The basket's wall decides whether the grind matters: asked once, kept.
  await expect(page).toHaveURL(/\/tasting\/[0-9a-f-]{36}$/);
  await expect(title(page)).toHaveText(t.kit.asks.basketWall);
  await page.getByRole("button", { name: t.kit.walls.single, exact: true }).click();
  await expect(title(page)).toHaveText(t.advice.titles.finer);
  await expect.poll(() => kitOf(id)).toMatchObject([{ basket_wall: "single" }]);

  const to = formatGrind(12);
  await expect(page.getByText(fill(t.advice.lines.grind, { from: "14", to }))).toBeAttached();
  await page.getByRole("button", { name: fill(t.advice.set, { grind: to }) }).click();
  await expect(page).toHaveURL(new RegExp(`${JOURNAL}$`));
  await expect(page.getByText(fill(t.journal.grind, { grind: to }))).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(t.journal.toTry) })).toBeVisible();

  // The next cup starts at the new grind, with nothing left of the last answers; a good one ends it.
  await page.getByRole("link", { name: t.journal.write }).click();
  await expect(field(page, t.common.grind)).toHaveValue(to);
  await expect(field(page, t.common.time)).toHaveValue("19");
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await pick(page, t.tasting.verdicts.good);
  await page.getByRole("button", { name: t.tasting.store }).click();
  await expect(title(page)).toHaveText(t.advice.titles.keep);
  await expect(page.getByText(t.advice.trends.better)).toBeVisible();
});

test("12 g in a 54 mm basket: which basket first, then more coffee", async ({
  browser,
  baseURL,
}) => {
  const { page } = await taster(browser, baseURL!);
  await page.goto(`${JOURNAL}/taste`);
  await pick(page, t.tasting.verdicts.bad);
  await pick(page, t.tasting.tastes.sour);
  await field(page, t.common.dose).fill("12");
  await field(page, t.common.yield).fill("24");
  await page.getByRole("button", { name: t.tasting.see }).click();

  await expect(title(page)).toHaveText(t.kit.asks.basketSize);
  await page.getByRole("button", { name: t.kit.sizes.double, exact: true }).click();
  await expect(title(page)).toHaveText(t.advice.titles.doseUp);
  const also = { from: formatGrams(24), to: formatGrams(36) };
  await expect(page.getByText(fill(t.advice.also, also))).toBeVisible();

  // The next cup starts from what was advised.
  await page.getByRole("link", { name: t.advice.ok }).click();
  await page.getByRole("link", { name: t.journal.write }).click();
  await expect(field(page, t.common.dose)).toHaveValue("18");
  await expect(field(page, t.common.yield)).toHaveValue("36");
});

test("a dual-wall basket changed after a cup: asked again, the grind takes over", async ({
  browser,
  baseURL,
}) => {
  const { page, id } = await taster(browser, baseURL!);
  const sour = async () => {
    await page.goto(`${JOURNAL}/taste`);
    await pick(page, t.tasting.verdicts.bad);
    await pick(page, t.tasting.tastes.sour);
    await page.getByRole("button", { name: t.tasting.see }).click();
    await expect(page).toHaveURL(/\/tasting\/[0-9a-f-]{36}$/);
  };
  const wall = (name: string) => page.getByRole("button", { name, exact: true });

  await sour();
  await expect(title(page)).toHaveText(t.kit.asks.basketWall);
  await wall(t.kit.walls.dual).click();
  await expect(page.getByText(t.advice.whys.sourDualWall)).toBeVisible();

  // Still dual: told to change it.
  await sour();
  await expect(title(page)).toHaveText(t.kit.asksAgain.basketWall);
  await wall(t.kit.walls.dual).click();
  await expect(title(page)).toHaveText(t.advice.titles.singleWall);
  await expect(wall(t.advice.owned.basketWall)).toBeVisible();

  // Changed: said when asked, before any advice.
  await sour();
  await expect(title(page)).toHaveText(t.kit.asksAgain.basketWall);
  await wall(t.kit.walls.single).click();
  await expect(title(page)).toHaveText(t.advice.titles.finer);
  await expect.poll(() => kitOf(id)).toMatchObject([{ basket_wall: "single" }]);
  await sour();
  await expect(title(page)).toHaveText(t.advice.titles.finer);
});

test("no scale, no timer: said once, kept for the next cup, and doses are whole grams", async ({
  browser,
  baseURL,
}) => {
  const { page, id } = await taster(browser, baseURL!);
  await page.goto(`${JOURNAL}/taste`);
  const unknown = (label: string) =>
    page
      .getByRole("group", { name: label.toLocaleLowerCase(), exact: true })
      .getByRole("button", { name: t.tasting.unknown });

  await answers(page);
  await expect(unknown(t.common.dose)).toHaveCount(0);
  await field(page, t.common.dose).fill("16,5");
  await field(page, t.common.dose).blur();
  await expect(field(page, t.common.dose)).toHaveValue("17");
  await moreCoffee(page).click();
  await expect(field(page, t.common.dose)).toHaveValue("18");

  // Tapped again, the value is back.
  await field(page, t.common.yield).fill("40");
  await unknown(t.common.yield).click();
  await expect(field(page, t.common.yield)).toHaveCount(0);
  await unknown(t.common.yield).click();
  await expect(field(page, t.common.yield)).toHaveValue("40");

  await unknown(t.common.yield).click();
  await unknown(t.common.time).click();
  await pick(page, t.tasting.verdicts.good);
  await page.getByRole("button", { name: t.tasting.store }).click();
  await expect(title(page)).toHaveText(t.advice.titles.keep);
  await expect(page.getByText(`14 · ${formatGrams(18)}`, { exact: true })).toBeVisible();
  const { data } = await admin()
    .from("tastings")
    .select("dose_g, yield_g, time_s")
    .eq("user_id", id);
  expect(data).toEqual([{ dose_g: 18, yield_g: null, time_s: null }]);

  await page.getByRole("link", { name: t.advice.ok }).click();
  await page.getByRole("link", { name: t.journal.write }).click();
  for (const label of [t.common.yield, t.common.time]) {
    await expect(unknown(label)).toHaveAttribute("aria-pressed", "true");
    await expect(field(page, label)).toHaveCount(0);
  }
});

test("a long value is never cut in its box, on the smallest phone", async ({
  browser,
  baseURL,
}) => {
  const { page } = await taster(browser, baseURL!);
  await page.setViewportSize({ width: 375, height: 548 });
  await page.goto(`${JOURNAL}/taste`);
  await answers(page);
  const values = [
    [t.common.dose, "100"],
    [t.common.yield, "36,5"],
    [t.common.yield, "250,5"],
    [t.common.time, "1200"],
  ];
  for (const [label, value] of values) {
    const input = field(page, label);
    await input.fill(value);
    await input.blur();
    await expect(input).toHaveValue(value);
    const box = page.getByRole("group", { name: label.toLocaleLowerCase(), exact: true });
    for (const part of [input, box]) {
      expect(await part.evaluate((el) => el.scrollWidth - el.clientWidth), value).toBeLessThan(1);
    }
  }
});

test("spurts twice: by hand first, then a WDT to buy, unless I have one", async ({
  browser,
  baseURL,
}) => {
  const { page, id } = await taster(browser, baseURL!);
  const spurts = async () => {
    await page.goto(`${JOURNAL}/taste`);
    await pick(page, t.tasting.verdicts.bad);
    await pick(page, t.tasting.tastes.sour);
    await pick(page, t.tasting.flows.spurts);
    await page.getByRole("button", { name: t.tasting.see }).click();
    await expect(page).toHaveURL(/\/tasting\/[0-9a-f-]{36}$/);
  };

  await spurts();
  await expect(title(page)).toHaveText(t.kit.asks.wdt);
  await page.getByRole("button", { name: t.kit.no, exact: true }).click();
  await expect(title(page)).toHaveText(t.advice.titles.distribute);
  await expect.poll(() => kitOf(id)).toMatchObject([{ wdt: false }]);

  await spurts();
  await expect(title(page)).toHaveText(t.advice.titles.buyWdt); // not asked again
  await page.getByRole("button", { name: t.advice.owned.wdt }).click();
  await expect.poll(() => kitOf(id)).toMatchObject([{ wdt: true }]);
});

test("stars, and a cup erased", async ({ browser, baseURL }) => {
  const { page, id } = await taster(browser, baseURL!);
  const db = admin();
  const { error } = await db.from("tastings").insert({
    user_id: id,
    coffee_id: NYERI,
    verdict: "good",
    grind: 14,
    dose_g: 18,
    yield_g: 36,
    time_s: 28,
    note: "Une belle tasse",
  });
  expect(error).toBeNull();

  await page.goto(JOURNAL);
  await page
    .getByRole("group", { name: t.journal.rate })
    .getByRole("radio", { name: plural(t.rating.mark, 4) })
    .click();
  await expect(page.getByRole("group", { name: t.journal.stars })).toBeVisible();
  await expect
    .poll(async () => (await db.from("user_coffees").select("stars").eq("user_id", id)).data)
    .toEqual([{ stars: 4 }]);

  const list = page.getByRole("region", { name: t.journal.list });
  await list.getByRole("link", { name: /Une belle tasse/ }).click();
  await page.getByRole("button", { name: t.advice.delete }).click();
  await page.getByRole("button", { name: t.advice.deleteConfirm, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${JOURNAL}$`));
  await expect(page.getByText(t.journal.empty)).toBeVisible();
});

test("small gear: opened from the profile, each answer kept, taken back when tapped again", async ({
  browser,
  baseURL,
}) => {
  const { page, id } = await taster(browser, baseURL!);
  await page.goto("/profile");
  await page.getByRole("link", { name: new RegExp(t.profile.kit) }).click();
  await expect(page).toHaveURL(/\/profile\/kit$/);
  await expect(page.getByText(fill(t.kit.fromMachine, { mm: 54 }))).toBeVisible();

  const kept = async () =>
    (await admin().from("kits").select("puck_screen, basket_mm, basket_g").eq("user_id", id))
      .data?.[0];
  const screen = page.getByRole("group", { name: t.kit.names.puckScreen });
  await screen.getByRole("radio", { name: t.kit.yes }).click();
  await expect(page.getByText(t.kit.newScreen)).toBeVisible();
  await page
    .getByRole("group", { name: t.kit.names.basketMm })
    .getByRole("radio", { name: millimetres(58) })
    .click();
  const dose = page.getByRole("textbox", { name: new RegExp(t.kit.names.basketG) });
  await dose.fill("18");
  await dose.blur();
  await expect.poll(kept).toEqual({ puck_screen: true, basket_mm: 58, basket_g: 18 });

  await screen.getByRole("radio", { name: t.kit.yes }).click();
  await expect(screen.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect.poll(kept).toEqual({ puck_screen: null, basket_mm: 58, basket_g: 18 });
});
