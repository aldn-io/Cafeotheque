import { expect, test } from "@playwright/test";
import { newAccount, sessionFor } from "./accounts";
import { typeBarcode } from "./capture-helpers";
import { fakes, t } from "./text";

/** As a new account, so the seed users' data stays as the other tests expect. */
test("a pre-ground coffee: no grind to set on the dial nor in its journal", async ({
  browser,
  baseURL,
}) => {
  const account = await newAccount("ground", "Lou");
  const context = await browser.newContext({
    storageState: await sessionFor(browser, baseURL!, account.email),
  });
  const page = await context.newPage();

  await typeBarcode(page);
  const bought = page.getByRole("group", { name: t.addCoffee.bought });
  const ground = bought.getByRole("button", { name: t.common.preGroundLabel });
  await expect(bought.getByRole("button", { name: t.addCoffee.beans })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  // Printed first: clicking a label on the move makes Playwright scroll the screen after it.
  await page
    .getByRole("article")
    .evaluate((label) => Promise.all(label.getAnimations().map((a) => a.finished)));
  await ground.click();
  await expect(ground).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: t.addCoffee.store }).click();

  // On the dial with the others, saying so where the setting would be.
  await expect(page).toHaveURL(/\/$/);
  const dial = page.getByRole("group", { name: t.dial.group });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(fakes.registry.name);
  await expect(dial.getByText(t.common.preGround, { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: t.dial.coarser })).toHaveCount(0);

  await page.getByRole("link", { name: t.dial.journal }).click();
  // Within main: the add screen stays mounted behind, hidden, with the same words on a button.
  const coffeePage = page.getByRole("main");
  await expect(coffeePage.getByText(t.common.preGroundLabel, { exact: true })).toBeVisible();
  const grindField = page.getByRole("group", { name: t.common.grind.toLocaleLowerCase() });

  // A bad cup of it: the advice never touches the grind.
  await page.getByRole("link", { name: t.journal.write }).click();
  await expect(coffeePage.getByText(t.common.preGround, { exact: true })).toBeVisible();
  await expect(grindField).toHaveCount(0);
  await page.getByRole("radio", { name: t.tasting.verdicts.bad }).check();
  await page.getByRole("radio", { name: t.tasting.tastes.sour }).check();
  await page.getByRole("button", { name: t.tasting.see }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.advice.titles.moreYield);
  await expect(page.getByText(t.advice.whys.sourPreGround)).toBeVisible();

  // The same coffee, bought in beans this time: it has a setting again.
  await typeBarcode(page);
  await expect(bought).toBeVisible();
  await page.getByRole("button", { name: t.addCoffee.store }).click();
  await expect(page.getByRole("status", { name: t.common.grind })).toHaveText("14");
  await context.close();
});
