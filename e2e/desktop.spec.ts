import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { fakeCamera } from "./capture-helpers";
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
    // The new coffee fades in: mid-fade, axe would measure a paler text.
    await page.evaluate(() =>
      Promise.allSettled(document.getAnimations().map((animation) => animation.finished)),
    );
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

  test("the recipe's 3D cup runs only while the app shows", async ({ page }) => {
    // Frames drawn for a hidden canvas pile up in the GPU process and freeze the next pages.
    await page.addInitScript(() => {
      const gl = WebGL2RenderingContext.prototype;
      const clear = gl.clear;
      const counter = Object.assign(window, { clears: 0 });
      gl.clear = function (mask) {
        counter.clears++;
        clear.call(this, mask);
      };
    });
    const clears = () => page.evaluate(() => (window as unknown as { clears: number }).clears);
    const gate = page.getByRole("heading", { level: 2, name: t.desktop.try });
    const cup = page.locator("canvas[data-ready]");

    await page.goto(GUJI);
    await expect(gate).toBeVisible();
    await page.waitForTimeout(1500); // time enough to fetch three.js and build the scene
    await expect(cup).toHaveCount(0);
    expect(await clears()).toBe(0);

    // The window made as narrow as a phone: the app shows, with its cup.
    await page.setViewportSize({ width: 430, height: 800 });
    await expect(cup).toBeVisible();
    await expect.poll(clears).toBeGreaterThan(0);

    // Wide again: the cup stops.
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(gate).toBeVisible();
    await expect(cup).toBeHidden();
    const stopped = await clears();
    await page.waitForTimeout(500);
    expect(await clears()).toBe(stopped);
  });

  test("the add-coffee camera films only while the app shows", async ({ page }) => {
    await fakeCamera(page);
    await page.addInitScript(() => {
      const { streams } = Object.assign(window, { streams: [] as MediaStream[] });
      const devices = navigator.mediaDevices;
      const open = devices.getUserMedia;
      devices.getUserMedia = async (constraints) => {
        const stream = await open(constraints);
        streams.push(stream);
        return stream;
      };
    });
    /** Times the camera was asked for, and how many of those still film. */
    const camera = () =>
      page.evaluate(() => {
        const { streams } = window as unknown as { streams: MediaStream[] };
        return { asked: streams.length, filming: streams.filter((s) => s.active).length };
      });
    const filming = async () => (await camera()).filming;
    const gate = page.getByRole("heading", { level: 2, name: t.desktop.try });
    const picture = page.locator("video + canvas");

    await page.goto("/add");
    await expect(gate).toBeVisible();
    await page.waitForTimeout(1000); // time enough for the hidden screen to ask
    expect(await camera()).toEqual({ asked: 0, filming: 0 });

    // The window made as narrow as a phone: the app shows, and films. Wide again, it stops.
    for (let round = 0; round < 2; round++) {
      await page.setViewportSize({ width: 430, height: 800 });
      await expect(picture).toHaveCSS("opacity", "1");
      expect(await filming()).toBe(1);

      await page.setViewportSize({ width: 1280, height: 800 });
      await expect(gate).toBeVisible();
      await expect.poll(filming).toBe(0);
    }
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
