import { expect, test, type Page } from "@playwright/test";
import { admin, newAccount, sessionFor } from "./accounts";
import { GUJI, GUJI_COFFEE, GUJI_CUP, GUJI_TASTE, GUJI_WRITE } from "./routes";
import { formatGrind } from "../src/lib/format";
import { t } from "./text";

/**
 * Every screen at real phone sizes, not just the mockup's 390 × 844.
 * 375 × 548: iPhone SE in Safari (toolbars shown) · 360 × 640: small Android ·
 * 390 × 664: iPhone 13 in Safari · 390 × 844: the mockup · 430 × 932: large iPhone.
 */
const sizes = [
  { width: 375, height: 548 },
  { width: 360, height: 640 },
  { width: 390, height: 664 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];

const routes = [
  "/",
  GUJI_COFFEE,
  GUJI_TASTE,
  GUJI_CUP,
  GUJI,
  GUJI_WRITE,
  "/recipes",
  "/add",
  "/profile",
  "/profile/add",
  "/profile/kit",
];

async function box(page: Page, selector: string) {
  const el = page.locator(selector).first();
  await el.waitFor(); // screens stream in behind <Suspense>
  const b = await el.boundingBox();
  if (!b) throw new Error(`no box for ${selector}`);
  return { top: b.y, bottom: b.y + b.height, left: b.x, right: b.x + b.width };
}

for (const size of sizes) {
  test.describe(`${size.width} × ${size.height}`, () => {
    test.use({ viewport: size });

    test("a long name and origin: the whole label shows, the title stays on screen", async ({
      page,
    }) => {
      await page.goto("/add");
      await page.getByRole("button", { name: t.addCoffee.modes.manual, exact: true }).click();
      const { name, origin, country } = t.addCoffee.fields;
      await page.getByLabel(name).fill("Café moulu BIO - Malongo La Tierra");
      await page.getByLabel(origin).fill("Resguardo Indigena de Paez, Tolima");
      await page.getByLabel(country).fill("Colombie");
      const fits = await page.getByRole("article").evaluate(async (label) => {
        await Promise.all(label.getAnimations().map((a) => a.finished));
        const paper = label.parentElement!.getBoundingClientRect();
        const bought = label.querySelector("[role=group]")!.getBoundingClientRect();
        const title = label.querySelector("h1")!.getBoundingClientRect();
        return { bought: paper.bottom - bought.bottom, title: paper.right - title.right };
      });
      expect(fits.bought).toBeGreaterThan(0); // beans or pre-ground can still be chosen
      expect(fits.title).toBeGreaterThan(0);
    });

    test("no screen scrolls sideways, titles fit their line", async ({ page }) => {
      for (const route of routes) {
        await page.goto(route);
        await page.locator("h1").first().waitFor();
        await page.evaluate(() => document.fonts.ready);
        const { overflowX, h1 } = await page.evaluate(() => {
          const h = document.querySelector("h1");
          return {
            overflowX: document.documentElement.scrollWidth - innerWidth,
            // A visually hidden heading is 1 px wide by design.
            h1: h && !h.classList.contains("visually-hidden") ? h.scrollWidth - h.clientWidth : 0,
          };
        });
        expect(overflowX, `${route} scrolls sideways`).toBeLessThanOrEqual(0);
        expect(h1, `${route} title overflows`).toBeLessThanOrEqual(1);
      }
    });

    test("The dial screen: info, dial and the swipe-up hint do not overlap", async ({ page }) => {
      await page.goto("/");
      await page.locator("h1").first().waitFor(); // streamed in behind <Suspense>
      await page.evaluate(() => document.fonts.ready);
      const link = await box(page, `a:has-text("${t.dial.journal}")`);
      const zone = await box(page, `[role=group][aria-label="${t.dial.group}"]`);
      const marker = await box(page, "[aria-pressed=true][data-marker]:visible");
      const hint = await box(page, `a[href="/add"]`);
      const previous = await box(page, `[aria-label="${t.dial.previous}"]`);
      const finer = await box(page, `[aria-label="${t.dial.finer}"]`);
      const coarser = await box(page, `[aria-label="${t.dial.coarser}"]`);
      const next = await box(page, `[aria-label="${t.dial.next}"]`);
      const sort = await box(page, `[role=group][aria-label="${t.dial.sort}"]`);
      expect(link.bottom).toBeLessThanOrEqual(zone.top);
      // « Le carnet » and the sort switch share a line.
      expect(link.right).toBeLessThanOrEqual(sort.left);
      expect(sort.right).toBeLessThanOrEqual(size.width);
      // − value + sits between the arrows that turn the dial.
      expect(previous.right).toBeLessThanOrEqual(finer.left);
      expect(coarser.right).toBeLessThanOrEqual(next.left);
      expect(marker.bottom).toBeLessThanOrEqual(hint.top);
      expect(hint.bottom).toBeLessThanOrEqual(size.height);
    });

    test("The dial screen: a long name does not move the roaster or « Le carnet »", async ({
      page,
    }) => {
      await page.goto("/");
      await page.locator("h1").first().waitFor(); // streamed in behind <Suspense>
      await page.evaluate(() => document.fonts.ready);
      const name = page.locator("h1").first();
      const below = async () => {
        const roaster = await name.evaluate(
          (h1) => h1.nextElementSibling!.getBoundingClientRect().top,
        );
        const link = await box(page, `a:has-text("${t.dial.journal}")`);
        return [Math.round(roaster), Math.round(link.top)];
      };
      const short = await below();
      // A long name is set smaller (lib/fit.ts): the smallest size it can take.
      await name.evaluate((h1) => h1.style.setProperty("--fit", "40px"));
      expect(await name.evaluate((h1) => getComputedStyle(h1).fontSize)).toBe("40px");
      expect(await below()).toEqual(short);
    });

    test("from the dial to a coffee's journal, the top row and the coffee stay where they are", async ({
      page,
    }) => {
      const header = async (route: string, topRow: string) => {
        await page.goto(route);
        await page.locator("h1").first().waitFor(); // streamed in behind <Suspense>
        await page.evaluate(() => document.fonts.ready);
        const row = await box(page, topRow);
        const block = await page
          .locator("h1")
          .first()
          .evaluate((h1) => ({
            // Country, name and roaster, and the block that holds them (the one held in place:
            // a box of another size would stretch the picture mid-transition), and the name's size.
            lines: [h1.parentElement!, ...h1.parentElement!.children].map((el) => {
              const r = el.getBoundingClientRect();
              return [r.left, r.top, r.width, r.height].map(Math.round);
            }),
            size: getComputedStyle(h1).fontSize,
          }));
        return { row: Math.round((row.top + row.bottom) / 2), ...block };
      };
      const dial = await header("/", `a[aria-label="${t.dial.openProfile}"]`);
      const coffee = await header(GUJI_COFFEE, `a:has-text("${t.journal.back}")`);
      expect(coffee).toEqual(dial);
    });

    test("Guided mode: the slot is on screen and every step fits it", async ({ page }) => {
      await page.goto(GUJI);
      const slot = await box(page, "[class*=slot][aria-hidden]");
      expect(slot.bottom).toBeLessThanOrEqual(size.height);
      const overflowing = await page
        .locator(`[aria-label="${t.play.list}"] li`)
        .evaluateAll((lis) => lis.filter((li) => li.scrollHeight > li.clientHeight + 1).length);
      expect(overflowing).toBe(0);
      const header = await box(page, "h1");
      const cup = await box(page, "canvas");
      expect(cup.top).toBeGreaterThanOrEqual(size.height < 620 ? header.bottom : 0);
    });

    test("main actions are on screen without scrolling", async ({ page }) => {
      const checks: [string, string][] = [
        [GUJI_COFFEE, `a:has-text("${t.journal.write}")`],
        [GUJI_TASTE, `button:has-text("${t.tasting.see}")`],
        ["/recipes", `a:has-text("${t.recipes.write}")`],
        ["/add", `button:has-text("${t.addCoffee.store}")`],
        ["/profile/add", `label:has-text("${t.addEquipment.takePhoto}")`],
        ["/", `a[href="/add"]`],
      ];
      for (const [route, selector] of checks) {
        await page.goto(route);
        await page.locator("h1").first().waitFor(); // streamed in behind <Suspense>
        await page.evaluate(() => document.fonts.ready);
        const b = await box(page, selector);
        expect(b.bottom, `${route}: ${selector}`).toBeLessThanOrEqual(size.height);
      }
    });
  });
}

/**
 * Past a fixed screen's bottom edge the page shows, under a browser's floating toolbar (iOS
 * Safari): it takes the colour of that edge.
 */
test("the page past a fixed screen takes the colour of its bottom edge", async ({ page }) => {
  const ground = () =>
    page.evaluate(() => {
      const probe = document.createElement("div");
      probe.style.color = "var(--ink)";
      document.body.append(probe);
      const ink = getComputedStyle(probe).color;
      probe.remove();
      const root = document.documentElement;
      const isInk = (el: Element) => getComputedStyle(el).backgroundColor === ink;
      return {
        still: root.dataset.still ?? null,
        // Safari 26 paints the area under its toolbar with the body's colour.
        ink: isInk(root) && isInk(document.body),
      };
    });

  // The dial ends on its ink disc; a client navigation away leaves no ink behind, and back
  // brings it again.
  await page.goto("/");
  await expect.poll(ground).toEqual({ still: "ink", ink: true });
  await page.getByRole("link", { name: t.dial.journal }).click();
  await expect(page).not.toHaveURL(/\/$/);
  await expect.poll(ground).toEqual({ still: null, ink: false });
  await page.goBack();
  await expect.poll(ground).toEqual({ still: "ink", ink: true });

  // Guided mode ends on paper.
  await page.goto(GUJI);
  await expect.poll(ground).toEqual({ still: "paper", ink: false });
});

/**
 * Installed, iOS paints behind the status bar with the page's colour: it takes the colour of the
 * screen's top edge, even when its bottom edge is ink (the dial).
 */
test("installed, the page takes the colour of the screen's top edge", async ({ page }) => {
  const colours = () =>
    page.evaluate(() =>
      [document.documentElement, document.body].map((el) => getComputedStyle(el).backgroundColor),
    );
  const paper = "rgb(233, 227, 216)"; // --paper #E9E3D8

  // No browser here can pass for an installed app: its rules are made to apply as they are.
  const install = () =>
    page.evaluate(() => {
      const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]);
      const installed = rules.filter(
        (r): r is CSSMediaRule =>
          r instanceof CSSMediaRule && r.conditionText.includes("display-mode: standalone"),
      );
      for (const rule of installed) rule.media.mediaText = "all";
      return installed.length;
    });

  await page.goto("/");
  expect(await install()).toBeGreaterThan(0);
  await expect(page.locator("html")).toHaveAttribute("data-still", "ink");
  await expect.poll(colours).toEqual([paper, paper]);

  await page.getByRole("link", { name: t.dial.swipeUp }).click();
  await expect(page.locator("html")).toHaveAttribute("data-top", "ink");
  await expect.poll(async () => (await colours()).includes(paper)).toBe(false);
  await page.getByRole("link", { name: t.common.close }).click();
  await expect.poll(colours).toEqual([paper, paper]);

  await page.goto("/profile/add");
  await install();
  await expect.poll(async () => (await colours()).includes(paper)).toBe(false);
});

test("− and + stay under the finger whatever the grind, at every size", async ({
  browser,
  baseURL,
}) => {
  const account = await newAccount("grind", "Lou");
  const db = admin();
  const { data: coffee, error } = await db
    .from("coffees")
    .insert({ name: "Yuppie", created_by: account.id })
    .select("id")
    .single();
  expect(error).toBeNull();
  const mine = { user_id: account.id, coffee_id: coffee!.id, num: 1, short_code: "YU" };
  expect((await db.from("user_coffees").insert({ ...mine, grind: 10.5 })).error).toBeNull();

  const context = await browser.newContext({
    storageState: await sessionFor(browser, baseURL!, account.email),
  });
  const page = await context.newPage();
  await page.goto("/");
  const grind = page.getByRole("status", { name: t.common.grind });
  await expect(grind).toHaveText(formatGrind(10.5));
  await page.evaluate(() => document.fonts.ready);

  for (const size of sizes) {
    await page.setViewportSize(size);
    const finer = await page.getByRole("button", { name: t.dial.finer }).boundingBox();
    const coarser = await page.getByRole("button", { name: t.dial.coarser }).boundingBox();
    // Pressed at the same two points all along: "10,5" → "10" → "9,5" → "9", and back.
    for (const [button, values] of [
      [finer!, [10, 9.5, 9]],
      [coarser!, [9.5, 10, 10.5]],
    ] as const) {
      for (const value of values) {
        await page.mouse.click(button.x + button.width / 2, button.y + button.height / 2);
        await expect(grind).toHaveText(formatGrind(value));
        expect(await page.getByRole("button", { name: t.dial.finer }).boundingBox()).toEqual(finer);
        expect(await page.getByRole("button", { name: t.dial.coarser }).boundingBox()).toEqual(
          coarser,
        );
      }
    }
  }
  await context.close();
});
