import { randomInt } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { admin, newAccount, sessionFor } from "./accounts";
import { expectLabel, typeBarcode } from "./capture-helpers";
import { fakes, fill, t } from "./text";

/** Someone photos are not read for: barcodes and typing work, and they can ask for the rest. */
test.describe.configure({ mode: "serial" });

let guest: { id: string; email: string; state: Awaited<ReturnType<typeof sessionFor>> } | undefined;
test.use({
  storageState: async ({ browser, baseURL }, provide) => {
    if (!guest) {
      const { id, email } = await newAccount("guest", "Nour", "elsewhere.test");
      guest = { id, email, state: await sessionFor(browser, baseURL!, email) };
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
  // Not 1: WebKit rounds sub-pixel positions, so a box fully in view can come out at 0.9996.
  await expect(page.getByText(t.access.lead)).toBeInViewport({ ratio: 0.99 });
  await expect(page.getByRole("button", { name: t.addCoffee.noPhoto })).toBeInViewport({
    ratio: 0.99,
  });
});

/** A valid EAN-13 of its own: nothing else in the suite scans it. */
function newBarcode() {
  const digits = `20${String(randomInt(1e10)).padStart(10, "0")}`;
  const sum = [...digits].reduce((n, d, i) => n + Number(d) * (i % 2 ? 3 : 1), 0);
  return `${digits}${(10 - (sum % 10)) % 10}`;
}

test("a barcode someone scanned before prints, and the way out of a wrong one is the form", async ({
  page,
}) => {
  const barcode = newBarcode();
  const { name, region, country, roaster, roast, weight_g } = fakes.registry;
  const { error } = await admin().from("coffees").insert({
    name,
    region,
    country,
    roaster,
    roast,
    weight_g,
    barcode,
    source: "registry",
    created_by: guest!.id,
  });
  expect(error).toBeNull();

  await typeBarcode(page, barcode);
  await expectLabel(page, fakes.registry.name);
  await page.getByRole("button", { name: t.addCoffee.wrongCoffeeByHand }).click();
  await expect(page.getByLabel(t.addCoffee.fields.name)).toHaveValue(fakes.registry.name);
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

test("nobody reads or joins the guest list by themselves; once invited, photos open", async ({
  page,
}) => {
  const { email } = guest!;
  const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false },
  });
  expect((await db.rpc("capture_invited")).error, "signed out").not.toBeNull();
  const link = await admin().auth.admin.generateLink({ type: "magiclink", email });
  await db.auth.verifyOtp({
    type: "magiclink",
    token_hash: link.data.properties!.hashed_token,
  });
  const invited = async () => (await db.rpc("capture_invited")).data;
  expect((await db.from("capture_guests").select("who")).error).not.toBeNull();
  expect((await db.from("capture_guests").insert({ who: email })).error).not.toBeNull();
  expect(await invited()).toBe(false);

  // One entry per address or domain, in lower case.
  const list = admin().from("capture_guests");
  for (const who of [email.toUpperCase(), "eve", "a@b.co,c@d.co", ""]) {
    expect((await list.insert({ who })).error, who).not.toBeNull();
  }
  expect((await list.insert({ who: email })).error).toBeNull();
  expect(await invited()).toBe(true);
  await page.goto("/profile/add");
  await expect(page.locator("input[type=file]")).toHaveCount(1);
  await expect(askButton(page)).toHaveCount(0);

  await list.delete().eq("who", email);
  expect(await invited()).toBe(false);
});
