import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { newAccount, signInPath } from "./accounts";
import { expectLabel, typeBarcode, uploadPhoto } from "./capture-helpers";
import {
  GUJI,
  GUJI_COFFEE,
  GUJI_CUP,
  GUJI_TASTE,
  GUJI_WRITE,
  MY_GUJI_EDIT,
  SIGNED_OUT,
} from "./routes";
import { fakes, t } from "./text";

const routes = [
  "/",
  GUJI_COFFEE,
  GUJI_TASTE,
  GUJI_CUP,
  GUJI,
  GUJI_WRITE,
  MY_GUJI_EDIT,
  "/add",
  "/profile",
  "/profile/add",
  "/profile/kit",
  "/recipes",
  "/recipes/write",
  "/cette-page-n-existe-pas",
];

async function expectNoViolations(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  // Metadata streams in: right after an action, WebKit can briefly have no <title>.
  await expect(page).toHaveTitle(/\S/);
  // Let screen transitions and the label's printing settle: mid-animation, axe measures
  // text against whatever slides past it (the scan line loops forever, so it is skipped).
  await page.evaluate(() =>
    Promise.allSettled(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
        .map((a) => a.finished),
    ),
  );
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.map(
      (v) => `${v.id}: ${v.nodes.map((n) => `${n.html} — ${n.failureSummary}`).join(" | ")}`,
    ),
  ).toEqual([]);
}

test.describe("no axe violations", () => {
  for (const route of routes) {
    test(route, async ({ page }) => {
      await page.goto(route);
      await page.locator("h1").first().waitFor(); // screens stream in behind <Suspense>
      await expectNoViolations(page);
    });
  }
});

test.describe("no axe violations once something happened", () => {
  test("My recipe: asked before deleting it", async ({ page }) => {
    await page.goto(MY_GUJI_EDIT);
    await page.getByRole("button", { name: t.edit.delete }).click();
    await page.getByRole("button", { name: t.edit.deleteConfirm, exact: true }).waitFor();
    await expectNoViolations(page);
  });

  test("A coffee's journal: asked before taking it off my dial", async ({ page }) => {
    await page.goto(GUJI_COFFEE);
    await page.getByRole("button", { name: t.journal.remove }).click();
    await page.getByRole("button", { name: t.journal.removeConfirm, exact: true }).waitFor();
    await expectNoViolations(page);
  });

  test("A bad cup: every question about it", async ({ page }) => {
    await page.goto(GUJI_TASTE);
    await page.getByRole("radio", { name: t.tasting.verdicts.bad }).check();
    await page.getByRole("radio", { name: t.tasting.pucks.tilted }).waitFor();
    await expectNoViolations(page);
  });

  test("A cup: its advice, once what it asked is answered", async ({ page }) => {
    await page.goto(GUJI_CUP);
    await page.getByRole("button", { name: t.advice.dontKnow }).click();
    await page.getByRole("button", { name: t.advice.delete }).click();
    await page.getByRole("button", { name: t.advice.deleteConfirm, exact: true }).waitFor();
    await expectNoViolations(page);
  });

  test("Add coffee: a coffee found in the registry", async ({ page }) => {
    await typeBarcode(page);
    await expectLabel(page, fakes.registry.name);
    await expectNoViolations(page);
  });

  test("Add coffee: manual, empty form", async ({ page }) => {
    await page.goto("/add");
    await page.getByRole("button", { name: t.addCoffee.modes.manual, exact: true }).click();
    await page.getByRole("button", { name: t.addCoffee.store }).waitFor();
    await expectNoViolations(page);
  });

  test("Add coffee: photo, read from the bag", async ({ page }) => {
    await page.goto("/add");
    await page.getByRole("button", { name: t.addCoffee.modes.photo, exact: true }).click();
    await expectNoViolations(page);
    await uploadPhoto(page);
    await expectLabel(page, t.addCoffee.source.photo);
    await expectNoViolations(page);
  });

  test("Equipment card: identified, then by hand", async ({ page }) => {
    await page.goto("/profile/add");
    await uploadPhoto(page);
    await expect(page.getByRole("button", { name: t.addEquipment.place })).toBeEnabled();
    await expectNoViolations(page);
    await page.getByRole("button", { name: t.addEquipment.correct }).click();
    await expectNoViolations(page);
  });
});

test.describe("no axe violations, signed out", () => {
  test.use(SIGNED_OUT);

  test("Sign-in: both steps", async ({ page }) => {
    await page.goto("/sign-in");
    await page.locator("h1").waitFor();
    await expectNoViolations(page);

    await page
      .getByLabel(t.signIn.email)
      .fill(`e2e-a11y-${randomUUID().slice(0, 8)}@cafeotheque.test`);
    await page.getByRole("button", { name: t.signIn.send }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.signIn.mailbox);
    await expectNoViolations(page);
  });

  test("Welcome: a first sign-in asks for a first name", async ({ page }) => {
    // A brand-new account, no first name yet.
    const { email } = await newAccount("a11y");
    await page.goto(await signInPath(email));
    await expect(page).toHaveURL(/\/welcome$/);
    await page.locator("h1").waitFor();
    await expectNoViolations(page);
  });
});
