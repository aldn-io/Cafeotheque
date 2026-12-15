import { expect, test } from "@playwright/test";
import { newAccount, sessionFor } from "./accounts";
import { expectLabel, typeBarcode } from "./capture-helpers";
import { KNOWN_BARCODE } from "./routes";
import { fakes, t } from "./text";

/**
 * A barcode always stands for what the registry says (the fake one here: CAPTURE_FAKE); a
 * scanned coffee corrected by hand becomes the user's own, without the barcode. As Max, a new
 * account, so the other suites' collections are not touched.
 */
let max: ReturnType<typeof sessionFor> | undefined;
test.use({
  storageState: async ({ browser, baseURL }, provide) => {
    max ??= newAccount("max", "Max").then(({ email }) => sessionFor(browser, baseURL!, email));
    await provide(await max);
  },
});

test("a scanned coffee corrected by hand is my own; the barcode still gives the registry's", async ({
  page,
}) => {
  await typeBarcode(page, KNOWN_BARCODE);
  await expectLabel(page, fakes.registry.name);
  await expectLabel(page, KNOWN_BARCODE);

  // Opened in the form, still the registry's coffee while nothing changes…
  await page.getByRole("button", { name: t.addCoffee.modes.manual, exact: true }).click();
  await expect(page.getByLabel(t.addCoffee.fields.name)).toHaveValue(fakes.registry.name);
  await expectLabel(page, KNOWN_BARCODE);
  // …and my own as soon as a field does: the barcode leaves the label.
  await page.getByLabel(t.addCoffee.fields.name).fill("Huila maison");
  await expectLabel(page, t.addCoffee.source.manual);
  await expectLabel(page, t.addCoffee.noBarcode);
  await page.getByRole("button", { name: t.addCoffee.store }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Huila maison");

  // Scanned again: the registry's coffee, not my correction. It joins mine on the dial.
  await typeBarcode(page, KNOWN_BARCODE);
  await expectLabel(page, fakes.registry.name);
  await expectLabel(page, KNOWN_BARCODE);
  await expect(page.getByRole("article")).not.toContainText("Huila maison");
  await page.getByRole("button", { name: t.addCoffee.store }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("[data-marker]:visible")).toHaveCount(2);
});
