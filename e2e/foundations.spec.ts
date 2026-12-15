import { expect, test } from "@playwright/test";
import { t } from "./text";

test.describe("P0 foundations", () => {
  test("home page is French and on paper", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page).toHaveTitle(t.meta.appName);

    // The screen; past its bottom edge, the page takes the dial's ink (layout.spec.ts).
    await expect(page.locator("main").first()).toHaveCSS(
      "background-color",
      "rgb(233, 227, 216)", // --paper #E9E3D8
    );
  });

  test("tokens are defined on :root", async ({ page }) => {
    await page.goto("/");
    const tokens = await page.evaluate(() => {
      const s = getComputedStyle(document.documentElement);
      // The production minifier may rewrite values (0.2 → .2), so normalise before comparing.
      return ["--paper", "--ink", "--accent", "--muted", "--ease"].map((n) =>
        s
          .getPropertyValue(n)
          .trim()
          .toLowerCase()
          .replace(/\s+/g, "")
          .replace(/(^|[(,])0\./g, "$1."),
      );
    });
    expect(tokens).toEqual([
      "#e9e3d8",
      "#191512",
      "#f2542d",
      "#6a6057",
      "cubic-bezier(.2,.8,.2,1)",
    ]);
  });

  test("the three typefaces load", async ({ page }) => {
    await page.goto("/");
    await page.locator("h1").first().waitFor(); // streamed in behind <Suspense>
    await page.evaluate(() => document.fonts.ready);

    const loaded = await page.evaluate(() =>
      [...document.fonts].filter((f) => f.status === "loaded").map((f) => `${f.family}|${f.style}`),
    );
    expect(loaded.some((f) => /Instrument Serif/i.test(f) && f.endsWith("|italic"))).toBe(true);
    expect(loaded.some((f) => /JetBrains Mono/i.test(f))).toBe(true);
    expect(loaded.some((f) => /Inter/i.test(f))).toBe(true);

    const titleFont = await page
      .getByRole("heading", { level: 1 })
      .evaluate((el) => getComputedStyle(el).fontFamily);
    expect(titleFont).toMatch(/Instrument Serif/i);
  });

  test("tokens specimen renders (dev only)", async ({ page }) => {
    test.skip(!!process.env.CI, "/dev/tokens is not served by production builds");
    await page.goto("/dev/tokens");
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByTestId("serif-104")).toBeVisible();
    await page.screenshot({ path: "test-results/tokens.png", fullPage: true });
  });
});
