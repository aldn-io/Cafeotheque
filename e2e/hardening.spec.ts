import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { admin, newAccount, signInPath } from "./accounts";
import { uploadPhoto } from "./capture-helpers";
import { SIGNED_OUT } from "./routes";
import { fill, t } from "./text";

/** P5: error screens, my recipes, the Gemini call ceiling, headers and the manifest. */

test("a bad link shows the not-found screen, with a way back to the dial", async ({ page }) => {
  const res = await page.goto("/cette-page-n-existe-pas");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.screens.notFoundHeading);
  await page.getByRole("link", { name: t.screens.backToDial }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("a recipe that does not exist is not found either", async ({ page }) => {
  await page.goto("/recipe/00000000-0000-4000-8000-000000000000");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.screens.notFoundHeading);
});

test("My recipes lists every recipe I wrote and opens them", async ({ page }) => {
  await page.goto("/profile");
  const row = page.getByRole("link", { name: new RegExp(t.profile.myRecipes) });
  const count = Number(/(\d+)/.exec((await row.textContent()) ?? "")?.[1]);
  expect(count).toBeGreaterThan(0);
  await row.click();

  await expect(page).toHaveURL(/\/recipes$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.recipes.heading);
  await expect(page.getByText(fill(t.recipes.count, { n: count }), { exact: true })).toBeVisible();
  const recipes = page.getByRole("listitem").getByRole("link");
  await expect(recipes).toHaveCount(count);

  await recipes.first().click(); // opens in guided mode
  await expect(page).toHaveURL(/\/recipe\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("link", { name: t.play.quit })).toBeVisible();
});

test("past 20 Gemini calls in a day, photos are refused and the form opens", async ({ page }) => {
  // A fresh account, so no other test shares its quota.
  const { email } = await newAccount("limit", "Max");

  // The ceiling lives in the database: calling the function directly cannot get round it.
  const { data: link, error } = await admin().auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw error;
  const max = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false },
  });
  await max.auth.verifyOtp({ type: "magiclink", token_hash: link.properties.hashed_token });
  for (let i = 0; i < 20; i++) {
    const { data } = await max.rpc("take_capture_call", { p_kind: "bag" });
    expect(data, `call ${i + 1}`).toBe(true);
  }
  expect((await max.rpc("take_capture_call", { p_kind: "bag" })).data).toBe(false);
  // Nobody can read or forge the log.
  expect((await max.from("capture_calls").select("id")).error).not.toBeNull();

  // In the app: the photo is refused with a French message, and the form opens.
  await page.goto(await signInPath(email, "/profile/add"));
  await expect(page).toHaveURL(/\/profile\/add$/);
  await uploadPhoto(page);
  await expect(page.getByText(t.errors.captureLimit)).toBeVisible();
  await expect(page.getByLabel(t.addEquipment.model)).toBeVisible();
});

test("a photo the browser cannot read, or a server that never answers, says so", async ({
  page,
}) => {
  await page.goto("/profile/add");
  const input = page.locator("input[type=file]");
  await expect(input).toBeEnabled();
  await input.setInputFiles({
    name: "pas-une-photo.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("not an image"),
  });
  const alert = page.getByRole("alert").filter({ hasText: /\S/ });
  await expect(alert).toHaveText(t.errors.photoUnreadable);

  // Server Actions post to the page itself: drop them, as a lost connection would.
  await page.route("**/profile/add", (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );
  await uploadPhoto(page);
  await expect(alert).toHaveText(t.errors.noAnswer);
  await expect(page.getByText(t.addEquipment.takePhoto)).toBeVisible();
});

test.describe("signed out", () => {
  test.use(SIGNED_OUT);

  test("security headers are on every response", async ({ request }) => {
    const res = await request.get("/sign-in");
    const h = res.headers();
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["permissions-policy"]).toContain("camera=(self)");
    expect(h["x-powered-by"]).toBeUndefined();
  });

  test("a sign-in link stays on the site, whatever its next=", async ({ page, baseURL }) => {
    const { email } = await newAccount("redirect", "Rémi");
    // A tab between the slashes: browsers drop it, which would make "//evil.invalid".
    await page.goto(await signInPath(email, "/\t/evil.invalid")).catch(() => undefined);
    await expect(page).toHaveURL(`${baseURL}/`);

    // Signed in: the session cookies are out of the page's scripts' reach.
    const session = (await page.context().cookies()).filter((c) => c.name.startsWith("sb-"));
    expect(session.length).toBeGreaterThan(0);
    for (const c of session) expect(c.httpOnly, c.name).toBe(true);
  });

  test("/version says which build runs, without a session", async ({ request }) => {
    const res = await request.get("/version", { maxRedirects: 0 });
    expect(res.status()).toBe(200);
    expect(res.headers()["cache-control"]).toContain("no-store");
    // A build made by hand, served outside Kubernetes (this one): nothing given to it.
    expect(await res.json()).toEqual({ image: null, commit: null, deployedAt: null });
  });

  test("the app can be installed: manifest and icons load without a session", async ({
    request,
  }) => {
    const res = await request.get("/manifest.webmanifest");
    expect(res.ok()).toBe(true);
    const manifest = await res.json();
    expect(manifest).toMatchObject({
      name: t.meta.appName,
      display: "standalone",
      lang: t.meta.languageTag,
    });
    for (const icon of manifest.icons as { src: string }[]) {
      const img = await request.get(icon.src);
      expect(img.headers()["content-type"], icon.src).toBe("image/png");
    }
  });
});
