import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { GUJI } from "./routes";
import { fill, t } from "./text";

/** A computer: a mouse and a wide window (lib/desktop.ts: DESKTOP_QUERY). */
const COMPUTER = { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false };

test.describe("on a computer", () => {
  test.use(COMPUTER);

  test("the app gives way to a QR code of the site", async ({ page, baseURL }) => {
    await page.goto(`${GUJI}?typed=anything`);
    // The only visible heading: the app's own screen is hidden.
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.meta.description);
    await expect(page.getByRole("heading", { level: 2, name: t.desktop.try })).toBeVisible();
    // The site's root, whatever address was opened, in the code, the text and the bar.
    const url = `${new URL(baseURL!).origin}/`;
    await expect(page.getByRole("img", { name: fill(t.desktop.qr, { url }) })).toBeVisible();
    await expect(page.getByText(new URL(url).host, { exact: true })).toBeVisible();
    await expect(page).toHaveURL(url);
    // Beside it, the dial turns by itself from one coffee to the next.
    const grind = page.getByText(/^\d+(,\d)?$/);
    const first = await grind.textContent();
    await expect(grind).not.toHaveText(first!, { timeout: 6000 });

    await page.evaluate(() => document.fonts.ready);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => v.id)).toEqual([]);
  });

  test("a signed-out visitor stays on the root, not the sign-in page", async ({
    page,
    baseURL,
  }) => {
    await page.context().clearCookies();
    await page.goto(GUJI);
    const url = `${new URL(baseURL!).origin}/`;
    await expect(page.getByRole("img", { name: fill(t.desktop.qr, { url }) })).toBeVisible();
    await expect(page).toHaveURL(url);
  });

  test("a narrow window keeps the app", async ({ page }) => {
    await page.setViewportSize({ width: 430, height: 800 });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: t.desktop.try })).toHaveCount(0);
    await expect(page.locator("main").first()).toBeVisible();
  });
});

test("phones never get the desktop page", async ({ page }) => {
  await page.goto(GUJI);
  await page.locator("h1").first().waitFor();
  await expect(page.getByRole("heading", { name: t.desktop.try })).toHaveCount(0);
  await expect(page.getByText(t.desktop.scan)).toHaveCount(0);
});
