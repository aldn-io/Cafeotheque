import { expect, test } from "@playwright/test";
import { expectLabel, fakeCamera } from "./capture-helpers";
import { KNOWN_BARCODE } from "./routes";
import { fakes, fill, t } from "./text";

/** What the scanner showed while it held a code: the banner, the paused picture, what it said. */
interface Held {
  shown: boolean;
  paused: boolean;
  said: string[];
}

/** The camera, with a fake one that films a barcode (capture-helpers.ts). */
test("the camera fades in, then a read code is shown clearly before its label prints", async ({
  page,
}) => {
  await fakeCamera(page);
  // A code is held 900 ms: recorded as it happens, as a slow runner may look once it has passed.
  await page.addInitScript((codeRead) => {
    const held: Held = { shown: false, paused: false, said: [] };
    (window as unknown as { held: Held }).held = held;
    new MutationObserver(() => {
      const said = document.querySelector("[role=status]")?.textContent;
      if (said && !held.said.includes(said)) held.said.push(said);
      if (document.body?.innerText.includes(codeRead)) {
        held.shown = true;
        if (document.querySelector("video")?.paused) held.paused = true;
      }
    }).observe(document, { subtree: true, childList: true, characterData: true });
  }, t.addCoffee.codeRead);
  await page.goto("/add");

  // The picture appears once it has settled, filling the viewfinder edge to edge although the
  // camera films upright (iOS draws a camera <video> letterboxed at first: the page shows a canvas).
  const picture = page.locator("video + canvas");
  await expect(picture).toHaveCSS("opacity", "1");
  const corners = await picture.evaluate((c: HTMLCanvasElement) => {
    const ctx = c.getContext("2d")!;
    const at = (x: number, y: number) => ctx.getImageData(x, y, 1, 1).data[3];
    return [at(0, 0), at(c.width - 1, 0), at(0, c.height - 1), at(c.width - 1, c.height - 1)];
  });
  expect(corners).toEqual([255, 255, 255, 255]);

  // Read: the picture holds still under the code, said aloud too.
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { held: Held }).held))
    .toEqual({
      shown: true,
      paused: true,
      said: [fill(t.addCoffee.codeReadAloud, { code: KNOWN_BARCODE })],
    });
  await expectLabel(page, fakes.registry.region);

  // Then the picture goes on, and the same code still in view is not read again.
  await expect(page.getByText(t.addCoffee.codeRead)).toBeHidden();
  await expect(page.locator("video")).toHaveJSProperty("paused", false);
  await page.waitForTimeout(1500);
  await expect(page.getByText(t.addCoffee.codeRead)).toBeHidden();
});

test("PHOTO films with the same camera, holds the photo taken, and can take another", async ({
  page,
}) => {
  await fakeCamera(page);
  await page.addInitScript(() => {
    const w = window as unknown as { asked: number };
    w.asked = 0;
    const devices = navigator.mediaDevices;
    const open = devices.getUserMedia;
    devices.getUserMedia = (c) => {
      w.asked++;
      return open(c);
    };
  });
  const photos: string[] = [];
  page.on("request", (r) => {
    const body = r.method() === "POST" ? (r.postData() ?? "") : "";
    if (body.includes("data:image/jpeg;base64,")) photos.push(body);
  });

  // A scan printed a label: "wrong coffee?" goes to the live picture, ready for a photo.
  await page.goto("/add");
  await expectLabel(page, fakes.registry.region);
  await page.getByRole("button", { name: t.addCoffee.wrongCoffee }).click();
  await expect(page.getByRole("article")).toHaveCount(0);
  await expect(page.locator("video + canvas")).toHaveCSS("opacity", "1");
  const video = page.locator("video");
  await expect(video).toHaveJSProperty("paused", false);

  const take = page.getByRole("button", { name: t.addCoffee.takePhoto });
  await take.click();
  await expectLabel(page, fakes.bag.region);
  await expect(video).toHaveJSProperty("paused", true);
  expect(photos).toHaveLength(1);
  expect(photos[0].length).toBeGreaterThan(5000); // a picture, not a blank

  // PHOTO again: another one. The camera was asked for once in all.
  await page.getByRole("button", { name: t.addCoffee.modes.photo, exact: true }).click();
  await expect(take).toBeEnabled();
  await expect(video).toHaveJSProperty("paused", false);
  expect(await page.evaluate(() => (window as unknown as { asked: number }).asked)).toBe(1);

  // Back to CODE, the barcode in view is read again.
  await page.getByRole("button", { name: t.addCoffee.modes.code, exact: true }).click();
  await expectLabel(page, fakes.registry.region);
});
