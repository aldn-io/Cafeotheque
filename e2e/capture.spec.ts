import { expect, test } from "@playwright/test";
import { newAccount, sessionFor } from "./accounts";
import { expectLabel, typeBarcode, uploadPhoto } from "./capture-helpers";
import { KNOWN_BARCODE } from "./routes";
import { fakes, fill, t } from "./text";

/**
 * P4: adding a coffee (code / photo / manual) and equipment, end to end, as Lou: a brand-new
 * account for each browser project and run, so projects running side by side never share a
 * collection. The barcode registry and Gemini answer with fixed data (CAPTURE_FAKE).
 * Serial: each step builds on Lou's collection from the one before.
 */
test.describe.configure({ mode: "serial" });

// Made once per worker. A failed serial group retries in a new worker, so from a new, empty Lou.
let lou: ReturnType<typeof sessionFor> | undefined;
test.use({
  storageState: async ({ browser, baseURL }, provide) => {
    lou ??= newAccount("lou", "Lou").then(({ email }) => sessionFor(browser, baseURL!, email));
    await provide(await lou);
  },
});

test("a new account starts with an empty dial", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.dial.emptyTitle);
});

test("CODE: bad and unknown barcodes say so, a known one prints and goes on the dial", async ({
  page,
}) => {
  await typeBarcode(page, "4006381333932"); // wrong check digit
  await expect(page.getByRole("alert").filter({ hasText: "code-barres" })).toHaveText(
    t.errors.barcodeInvalid,
  );

  await typeBarcode(page, "036000291452"); // valid UPC-A, not in the fake registry
  await expect(page.getByText(t.errors.notInRegistry)).toBeVisible();

  await typeBarcode(page, KNOWN_BARCODE);
  await expectLabel(page, t.addCoffee.source.registry);
  await expectLabel(page, fakes.registry.name);
  await expectLabel(page, fill(t.common.number, { num: "01" }));

  await page.getByRole("button", { name: t.addCoffee.store }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(fakes.registry.name);
  await expect(page.locator("[data-marker]:visible")).toHaveCount(1);
});

test("an added coffee comes without a recipe: its page offers to write one", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: t.dial.recipes }).click();
  await expect(page).toHaveURL(/\/coffee\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(fakes.registry.name);
  await expect(page.getByText(t.coffee.empty)).toBeVisible();
  await expect(page.getByRole("link", { name: t.coffee.write })).toBeVisible();
});

test("scanning a coffee already in the collection does not add it twice", async ({ page }) => {
  await typeBarcode(page, KNOWN_BARCODE);
  await expectLabel(page, fakes.registry.name);
  await page.getByRole("button", { name: t.addCoffee.store }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("[data-marker]:visible")).toHaveCount(1);
});

test("PHOTO: Gemini reads the bag, the reading can be corrected by hand", async ({ page }) => {
  await page.goto("/add");
  await page.getByRole("button", { name: t.addCoffee.modes.photo, exact: true }).click();
  await uploadPhoto(page);
  await expectLabel(page, t.addCoffee.source.photo);
  await expectLabel(page, fakes.bag.name);
  await expectLabel(page, [fakes.bag.region, fakes.bag.country, fakes.bag.roaster].join(" · "));

  await page.getByRole("button", { name: t.addCoffee.correct }).click();
  await expect(page.getByLabel(t.addCoffee.fields.name)).toHaveValue(fakes.bag.name);
  await page.getByLabel(t.addCoffee.fields.name).fill("Sidamo Bensa");
  await expectLabel(page, t.addCoffee.source.manual);
  await expectLabel(page, "Sidamo Bensa");

  await page.getByRole("button", { name: t.addCoffee.store }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sidamo Bensa");
  const places = `${fakes.bag.region} · ${fakes.bag.country}`.toLocaleUpperCase();
  await expect(page.getByText(places, { exact: true })).toBeVisible();
  await expect(page.locator("[data-marker]:visible")).toHaveCount(2);
});

test("MANUEL: the label prints once the name is filled", async ({ page }) => {
  await page.goto("/add");
  await page.getByRole("button", { name: t.addCoffee.modes.manual, exact: true }).click();
  const store = page.getByRole("button", { name: t.addCoffee.store });
  await expect(store).toBeDisabled();

  // Where it comes from is not enough, nor needed: blends often do not say.
  await page.getByLabel(t.addCoffee.fields.country).fill("Brazil");
  await expect(page.getByRole("article")).toHaveCount(0);
  await page.getByLabel(t.addCoffee.fields.name).fill("Cerrado Mineiro");
  await page.getByLabel(t.addCoffee.fields.roast).selectOption("dark");
  await expectLabel(page, `Brazil · ${t.addCoffee.unknownRoaster}`);
  await page.getByLabel(t.addCoffee.fields.country).fill("");
  await expectLabel(page, t.addCoffee.unknownRoaster);
  await expect(store).toBeEnabled();

  await store.click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Cerrado Mineiro");
  await expect(page.locator("[data-marker]:visible")).toHaveCount(3);
});

test("lifted from the dial, a stored coffee is on the dial when it drops back", async ({
  page,
}) => {
  // The URL goes back to / with the history: the dial must not show the data from before.
  await page.goto("/");
  await expect(page.locator("[data-marker]:visible")).toHaveCount(3);
  await page.getByRole("link", { name: t.dial.swipeUp }).click();
  await expect(page).toHaveURL(/\/add$/);
  await page.getByRole("button", { name: t.addCoffee.modes.manual, exact: true }).click();
  await page.getByLabel(t.addCoffee.fields.name).fill("Yirgacheffe");
  await page.getByLabel(t.addCoffee.fields.country).fill("Ethiopia");
  await page.getByRole("button", { name: t.addCoffee.store }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Yirgacheffe");
  await expect(page.locator("[data-marker]:visible")).toHaveCount(4);
});

test("− and + set my grind for a coffee; its page writes a recipe at that grind", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Yirgacheffe");
  const grind = page.getByRole("status", { name: t.common.grind });
  await expect(grind).toHaveText("14"); // no grinder yet: mid-way on the default scale
  await page.getByRole("button", { name: t.dial.coarser }).click();
  await page.getByRole("button", { name: t.dial.coarser }).click();
  await expect(grind).toHaveText("15");

  // Leaving the dial saves it at once.
  await page.getByRole("link", { name: t.dial.recipes }).click();
  await expect(page.getByText(fill(t.coffee.grind, { grind: "15" }))).toBeVisible();
  await page.reload();
  await expect(page.getByText(fill(t.coffee.grind, { grind: "15" }))).toBeVisible();

  await page.getByRole("link", { name: t.coffee.write }).click();
  await page.getByLabel(t.edit.titleLabel).fill("Yirga du matin");
  await page.getByRole("button", { name: t.edit.publish }).click();
  // Published: back to the coffee's recipes.
  await expect(page).toHaveURL(/\/coffee\/[0-9a-f-]{36}$/);
  const list = page.getByRole("region", { name: t.coffee.list });
  await list.getByRole("button", { name: t.coffee.orders.mine }).click();
  await expect(list.getByRole("link")).toContainText("Yirga du matin");
  await expect(list.getByRole("link")).toContainText(`${t.common.grind} 15`);
});

test("the dial can go by roaster instead of name, and keeps that order", async ({ page }) => {
  // Lou's coffees by name: Cerrado Mineiro, Huila, Sidamo Bensa, Yirgacheffe. Only Sidamo Bensa
  // has a roaster (the photo's), so by roaster it comes first and the unknown ones follow.
  await page.goto("/");
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toHaveText("Yirgacheffe");
  const sort = page.getByRole("group", { name: t.dial.sort });
  await sort.getByRole("button", { name: t.dial.orders.roaster }).click();
  await expect(sort.getByRole("button", { name: t.dial.orders.roaster })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(title).toHaveText("Yirgacheffe"); // the coffee under the pointer stays
  await page.getByRole("button", { name: t.dial.next }).click();
  await expect(title).toHaveText("Sidamo Bensa");

  // Kept with the profile.
  await page.reload();
  await expect(sort.getByRole("button", { name: t.dial.orders.roaster })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(title).toHaveText("Yirgacheffe");
  await page.getByRole("button", { name: t.dial.previous }).click();
  await expect(title).toHaveText("Huila"); // by roaster: Huila, then Yirgacheffe

  await sort.getByRole("button", { name: t.dial.orders.name }).click();
  await page.getByRole("button", { name: t.dial.next }).click();
  await expect(title).toHaveText("Sidamo Bensa"); // by name: Huila, then Sidamo Bensa
});

test("The equipment card: Gemini names the appliance, a correction goes on the shelf", async ({
  page,
}) => {
  await page.goto("/profile/add");
  await uploadPhoto(page);
  const card = page.getByRole("article");
  await expect(card).toContainText(
    fill(t.addEquipment.caption, { slot: "01", type: t.equipment.types.grinder }),
  );
  await expect(card).toContainText(fill(t.equipment.scale, { min: 0, max: 50, every: 10 }));

  await page.getByRole("button", { name: t.addCoffee.correct }).click();
  await page.getByLabel(t.addEquipment.brand).fill("Comandante");
  await page.getByLabel(t.addEquipment.model).fill("C40");
  await page.getByRole("button", { name: t.addEquipment.place }).click();

  await expect(page).toHaveURL(/\/profile$/);
  const shelf = page.getByRole("list", { name: t.profile.shelf });
  await expect(shelf).toContainText(
    fill(t.addEquipment.caption, { slot: "01", type: t.equipment.types.grinder }),
  );
  await expect(shelf).toContainText("Comandante C40");
  await expect(shelf).toContainText(fill(t.profile.free, { slot: "02" }));
});

test("The equipment card without a photo: typed by hand", async ({ page }) => {
  await page.goto("/profile/add");
  await page.getByRole("button", { name: t.addEquipment.noPhoto }).click();
  await page.getByLabel(t.addEquipment.type).selectOption("machine");
  await expect(page.getByText(t.addEquipment.scaleLegend)).toHaveCount(0);
  const place = page.getByRole("button", { name: t.addEquipment.place });
  await expect(place).toBeDisabled();
  await page.getByLabel(t.addEquipment.model).fill("Bambino");
  await place.click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByRole("list", { name: t.profile.shelf })).toContainText(
    fill(t.addEquipment.caption, { slot: "02", type: t.equipment.types.machine }),
  );
});

test("The equipment card starts afresh each time it opens", async ({ page }) => {
  await page.goto("/profile");
  const card = page.getByRole("article");
  const shelf = page.getByRole("list", { name: t.profile.shelf });
  const empty = async () => {
    await expect(page).toHaveURL(/\/profile\/add$/);
    await expect(
      page.locator("label:visible", { hasText: t.addEquipment.takePhoto }),
    ).toBeVisible();
    await expect(card).toHaveCount(0);
    await expect(page.locator("img[src^='data:']:visible")).toHaveCount(0);
  };
  const open = () => page.locator('a[href="/profile/add"]:visible').first().click();

  // Put on the counter: the next one is a new appliance, not the last one again.
  await open();
  await empty();
  await uploadPhoto(page);
  await expect(card).toBeVisible();
  await page.getByRole("button", { name: t.addEquipment.place }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(shelf).toContainText(fill(t.profile.free, { slot: "04" }));
  await open();
  await empty();

  // Given up halfway, too.
  await uploadPhoto(page);
  await expect(card).toContainText(
    fill(t.addEquipment.caption, { slot: "04", type: t.equipment.types.grinder }),
  );
  await page.getByRole("link", { name: t.common.close }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await open();
  await empty();
});
