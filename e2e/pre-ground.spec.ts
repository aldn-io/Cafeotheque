import { expect, test } from "@playwright/test";
import { newAccount, sessionFor } from "./accounts";
import { typeBarcode } from "./capture-helpers";
import { fakes, fill, t } from "./text";

/** As a new account, so the seed users' data stays as the other tests expect. */
test("a pre-ground coffee: no grind to set on the dial, nor in its recipe", async ({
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
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(fakes.registry.region);
  await expect(dial.getByText(t.common.preGround, { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: t.dial.coarser })).toHaveCount(0);

  await page.getByRole("link", { name: t.dial.recipes }).click();
  // Within main: the add screen stays mounted behind, hidden, with the same words on a button.
  const coffeePage = page.getByRole("main");
  await expect(coffeePage.getByText(t.common.preGroundLabel, { exact: true })).toBeVisible();
  await page.getByRole("link", { name: t.coffee.write }).click();
  await expect(page.getByText(t.edit.rows.preGround)).toBeVisible();
  const grindField = t.common.grind.toLocaleLowerCase();
  await expect(page.getByRole("group", { name: grindField })).toHaveCount(0);

  // Kept private: the coffee is shared with the other tests.
  const title = `Moulu ${account.id.slice(0, 6)}`;
  await page.getByLabel(t.edit.titleLabel).fill(title);
  await page.getByRole("button", { name: t.edit.keep }).click();
  const list = page.getByRole("region", { name: t.coffee.list });
  await list.getByRole("button", { name: t.coffee.orders.mine }).click();
  const recipe = list.getByRole("link", { name: title });
  await expect(recipe).toContainText(t.common.preGroundLabel);
  await recipe.click();
  await expect(page.getByText(fill(t.steps.preGround, { dose: 18 })).first()).toBeVisible();

  // The same coffee, bought in beans this time: it has a setting again.
  await typeBarcode(page);
  await expect(bought).toBeVisible();
  await page.getByRole("button", { name: t.addCoffee.store }).click();
  await expect(page.getByRole("status", { name: t.common.grind })).toHaveText("14");
  await context.close();
});
