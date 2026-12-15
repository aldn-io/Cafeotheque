import { expect, test, type Page } from "@playwright/test";
import { newAccount, sessionFor } from "./accounts";
import { expectLabel, typeBarcode } from "./capture-helpers";
import { fakes, fill, t } from "./text";

/** Someone photos are not read for: barcodes and typing work, and they can ask for the rest. */
test.describe.configure({ mode: "serial" });

let guest: { email: string; state: Awaited<ReturnType<typeof sessionFor>> } | undefined;
test.use({
  storageState: async ({ browser, baseURL }, provide) => {
    if (!guest) {
      const { email } = await newAccount("guest", "Nour", "elsewhere.test");
      guest = { email, state: await sessionFor(browser, baseURL!, email) };
    }
    await provide(guest.state);
  },
});

/** The requests the app's owner received from `email` (Mailpit, the local test inbox). */
async function requestsFrom(email: string) {
  const mailpit = "http://127.0.0.1:54324/api/v1";
  const query = encodeURIComponent(`to:"owner@cafeotheque.test" reply-to:"${email}"`);
  const { messages } = await fetch(`${mailpit}/search?query=${query}`).then((r) => r.json());
  return messages as { ID: string; Subject: string }[];
}

const askButton = (page: Page) => page.getByRole("button", { name: t.access.ask });

test("asking from the add-coffee screen e-mails the owner, who can reply", async ({ page }) => {
  await page.goto("/add");
  await page.getByRole("button", { name: t.addCoffee.modes.photo, exact: true }).click();
  await expect(page.getByText(t.access.byInvitation)).toBeVisible();
  await expect(page.locator("input[type=file]")).toHaveCount(0);
  await askButton(page).click();
  await expect(page.getByText(t.access.sent)).toBeVisible();
  await expect(askButton(page)).toHaveCount(0);

  const email = guest!.email;
  await expect.poll(async () => (await requestsFrom(email)).length).toBe(1);
  expect((await requestsFrom(email))[0].Subject).toBe(
    fill(t.accessMail.subject, { app: t.meta.appName, email }),
  );
});

test("the smallest phone shows the whole request, and the way to the form", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 548 });
  await page.goto("/add");
  await page.getByRole("button", { name: t.addCoffee.modes.photo, exact: true }).click();
  await expect(page.getByText(t.access.lead)).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: t.addCoffee.noPhoto })).toBeInViewport({
    ratio: 1,
  });
});

test("a barcode still adds a coffee, and the way out of a wrong one is the form", async ({
  page,
}) => {
  await typeBarcode(page);
  await expectLabel(page, fakes.registry.region);
  await page.getByRole("button", { name: t.addCoffee.wrongCoffeeByHand }).click();
  await expect(page.getByLabel(t.addCoffee.fields.origin)).toHaveValue(fakes.registry.region);
});

test("equipment starts on the form, by model reference", async ({ page }) => {
  await page.goto("/profile/add");
  await expect(page.locator("input[type=file]")).toHaveCount(0);
  await expect(askButton(page)).toBeVisible();
  await page.getByLabel(t.addEquipment.type).selectOption("machine");
  await page.getByLabel(t.addEquipment.model, { exact: true }).fill("SES500");
  await page.getByRole("button", { name: t.addEquipment.place }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByRole("list", { name: t.profile.shelf })).toContainText("SES500");
});

test("three requests a day at most", async ({ page }) => {
  for (const expected of [t.access.sent, t.access.sent, t.errors.accessLimit]) {
    await page.goto("/profile/add");
    await askButton(page).click();
    await expect(page.getByText(expected)).toBeVisible();
  }
});
