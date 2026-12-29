import { expect, test, type Page } from "@playwright/test";
import { coffeeId } from "../scripts/seed-ids";
import { typeBarcode } from "./capture-helpers";
import { GUJI, GUJI_COFFEE, GUJI_WRITE } from "./routes";
import { formatRatio } from "../src/lib/format";
import { fill, matching, t } from "./text";

test.describe("The dial", () => {
  test("arrows, keyboard and markers change the coffee", async ({ page }) => {
    await page.goto("/");
    const title = page.getByRole("heading", { level: 1 });
    await expect(title).toHaveText("Guji");

    // From A to Z: Cerrado, Guji, Huila, Nyeri.
    await page.getByRole("button", { name: t.dial.next }).click();
    await expect(title).toHaveText("Huila");

    await page
      .getByRole("button", { name: fill(t.dial.marker, { code: "HU", name: "Huila" }) })
      .focus();
    await page.keyboard.press("ArrowLeft");
    await expect(title).toHaveText("Guji");
    await expect(
      page.getByRole("button", { name: fill(t.dial.marker, { code: "GU", name: "Guji" }) }),
    ).toBeFocused();

    await page
      .getByRole("button", { name: fill(t.dial.marker, { code: "NY", name: "Nyeri" }) })
      .click();
    await expect(title).toHaveText("Nyeri");
  });

  test("turning the dial clicks from coffee to coffee, from A to Z", async ({ page }) => {
    await page.goto("/");
    const title = page.getByRole("heading", { level: 1 });
    // One stop per coffee, by name: Cerrado, Guji, Huila, Nyeri.
    await expect(title).toHaveText("Guji");

    // Drag left by 150 px (≈ −52°, two stops of 26°): the coffee follows while turning.
    const box = (await page.locator("[data-dragging]").boundingBox())!;
    const y = box.y + 120;
    await page.mouse.move(345, y);
    await page.mouse.down();
    for (let x = 345; x >= 195; x -= 10) await page.mouse.move(x, y);
    await expect(page.locator("[data-dragging='true']")).toHaveCount(1);
    await expect(title).toHaveText("Nyeri");
    await page.mouse.up();
    await expect(title).toHaveText("Nyeri");
  });
});

test.describe("Lifting the dial", () => {
  test("a short drag springs back; past the latch, letting go adds a coffee", async ({ page }) => {
    await page.goto("/");
    const title = page.getByRole("heading", { level: 1 });
    await expect(title).toHaveText("Guji");
    const restY = (await title.boundingBox())!.y;
    const hint = page.getByRole("link", { name: t.dial.swipeUp });
    const start = (await hint.boundingBox())!;
    const x = start.x + start.width / 2;
    const y = start.y + start.height / 2;
    const drag = async (distance: number) => {
      await page.mouse.move(x, y);
      await page.mouse.down();
      for (let d = 10; d <= distance; d += 10) await page.mouse.move(x, y - d);
    };

    // A short drag pulls the surface with the finger, then springs back. The finger stops before
    // letting go: released on the move, 70 px in a fast browser is a flick, which sends it
    // (lib/lift.ts: FLING).
    await drag(70);
    expect((await title.boundingBox())!.y).toBeLessThan(restY - 50);
    await page.waitForTimeout(200);
    await page.mouse.up();
    await expect.poll(async () => (await title.boundingBox())!.y).toBeCloseTo(restY, 0);
    await expect(page).toHaveURL(/\/$/);

    // A long one latches (the hint says so), and letting go lifts to the add-coffee screen.
    await drag(300);
    await expect(page.getByRole("link", { name: t.dial.release })).toBeVisible();
    await page.mouse.up();
    await expect(page).toHaveURL(/\/add$/);
    await expect(page.getByRole("button", { name: t.addCoffee.store })).toBeVisible();
  });

  test("dragging the add-coffee screen down drops it back onto the dial", async ({ page }) => {
    await page.goto("/add");
    const close = page.getByRole("link", { name: t.common.close });
    await expect(close).toBeVisible();
    const top = (await close.boundingBox())!;
    // Start beside the close button, on the top bar.
    const x = top.x + top.width + 120;
    const y = top.y + top.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let d = 10; d <= 300; d += 10) await page.mouse.move(x, y + d);
    await page.mouse.up();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Guji");
  });
});

test.describe("Guided mode", () => {
  /**
   * Scrolls the step list, and says so again: a scroll that lands before hydration leaves the
   * list there, and scrolling to the same place on the next try fires no event.
   */
  const scrollAndTell = (el: Element, top: number) => {
    el.scrollTo({ top });
    el.dispatchEvent(new Event("scroll"));
  };

  test("scrolling moves the step, the light copy and the cup", async ({ page }) => {
    await page.goto(GUJI);
    const list = page
      .getByRole("region", { name: t.play.list })
      .or(page.locator(`[aria-label="${t.play.list}"]`));
    await expect(page.getByText(fill(t.play.position, { current: 1, total: 5 }))).toBeVisible();

    await expect(async () => {
      await list.evaluate(scrollAndTell, 522);
      await expect(page.getByText(fill(t.play.position, { current: 3, total: 5 }))).toBeVisible({
        timeout: 300,
      });
    }).toPass();
    await expect(page.getByRole("img", { name: t.cup.bottom })).toBeVisible();

    const mirror = await page
      .locator("[class*=mirror]")
      .evaluate((el) => getComputedStyle(el).transform);
    expect(mirror).toBe("matrix(1, 0, 0, 1, 0, -522)");
  });

  test("a scroll that stops between two steps settles on one", async ({ page }) => {
    await page.goto(GUJI);
    const list = page.locator(`[aria-label="${t.play.list}"]`);
    // Wait for hydration: the step counter follows the scroll once the handler is attached.
    await expect(async () => {
      await list.evaluate(scrollAndTell, 261);
      await expect(page.getByText(fill(t.play.position, { current: 2, total: 5 }))).toBeVisible({
        timeout: 300,
      });
    }).toPass();
    await list.evaluate((el) => {
      el.style.scrollSnapType = "none"; // exercise the JS fallback, as on browsers without snap
      el.scrollTo({ top: 400 });
    });
    await expect
      .poll(() => list.evaluate((el) => Math.round(el.scrollTop)), { timeout: 10_000 })
      .toBe(522);
  });
});

test.describe("Recipe editor", () => {
  test("adds, edits and reorders steps", async ({ page }) => {
    await page.goto(GUJI_WRITE);
    await page.getByRole("button", { name: t.edit.addExtra }).click();
    await page.keyboard.type("A square of chocolate");
    await page.getByRole("button", { name: matching(t.edit.addNoteTo) }).click();
    await page.keyboard.type("It melts during extraction");
    await page.getByRole("button", { name: t.edit.addStep }).click();
    await page.keyboard.type("Stir");

    await page
      .getByRole("button", { name: fill(t.edit.increase, { field: t.common.yield.toLowerCase() }) })
      .click();
    await expect(page.getByText(fill(t.edit.rows.stop, { out: 37 }))).toBeVisible();
    await expect(
      page.getByText(fill(t.common.ratio, { ratio: formatRatio(18, 37) })),
    ).toBeVisible();

    // Keyboard drag: "Stir" one row up, above the extra.
    await page.getByRole("button", { name: fill(t.edit.row.move, { name: "Stir" }) }).focus();
    // Each key waits for dnd-kit's announcement, as a screen-reader user would hear it.
    const live = page.locator("[id^=DndLiveRegion]");
    // Rows: grind, shot, the extra, "Stir" (4th), stop.
    await page.keyboard.press("Space");
    await expect(live).toContainText(fill(t.edit.drag.over, { name: "Stir", position: 4 }));
    await page.keyboard.press("ArrowUp");
    await expect(live).toContainText(fill(t.edit.drag.over, { name: "Stir", position: 3 }));
    await page.keyboard.press("Space");
    await expect(live).toContainText(fill(t.edit.drag.end, { name: "Stir", position: 3 }));
    await expect
      .poll(() =>
        page
          .getByRole("textbox", {
            name: new RegExp(`^(${t.edit.row.stepLabel}|${t.edit.row.extraLabel})$`),
          })
          .evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value)),
      )
      .toEqual(["Stir", "A square of chocolate"]);

    await page.getByRole("button", { name: fill(t.edit.row.remove, { name: "Stir" }) }).click();
    await expect(page.getByRole("textbox", { name: t.edit.row.stepLabel })).toHaveCount(0);
  });
});

test.describe("motion", () => {
  test("the label prints out of the slot", async ({ page }) => {
    await typeBarcode(page);
    const name = await page
      .getByRole("article")
      .evaluate((el) => getComputedStyle(el).animationName);
    expect(name).toMatch(/(^|_)print$/); // CSS Modules prefix keyframe names
  });

  test("a manual label prints once, when the name is first filled", async ({ page }) => {
    await page.goto("/add");
    await page.getByRole("button", { name: t.addCoffee.modes.manual, exact: true }).click();
    await page.getByLabel(t.addCoffee.fields.name).fill("Cerrado Mineiro");
    await page.getByLabel(t.addCoffee.fields.country).fill("Brazil");
    const label = page.getByRole("article");
    expect(await label.evaluate((el) => getComputedStyle(el).animationName)).toMatch(/(^|_)print$/);

    // Typing on edits the printed label in place: same element, no second print.
    await label.evaluate((el) => el.setAttribute("data-probe", ""));
    await page.getByLabel(t.addCoffee.fields.roaster).fill("Roastery");
    await expect(label).toContainText("Roastery");
    await expect(label).toHaveAttribute("data-probe", "");
  });

  test("reduced motion: no dial spin, label fades, no steam loop", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const dial = page.locator("[data-dragging]");
    expect(await dial.evaluate((el) => getComputedStyle(el).transitionDuration)).toBe("0s");

    await typeBarcode(page);
    expect(
      await page.getByRole("article").evaluate((el) => getComputedStyle(el).animationName),
    ).toMatch(/(^|_)print-fade$/);

    await page.goto(GUJI);
    const steam = page.locator("svg path[class*=rise]").first();
    expect(await steam.evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
  });
});

test.describe("The dial and the add-coffee view are one page", () => {
  test("adding opens in place: no page load, /add in the URL, back returns", async ({ page }) => {
    // Count camera requests: the dial must never ask for the camera.
    await page.addInitScript(() => {
      const w = window as unknown as { cameraAsked: number };
      w.cameraAsked = 0;
      const refuse = async () => {
        w.cameraAsked++;
        throw new DOMException("no camera here", "NotAllowedError");
      };
      // On the prototype: WebKit swaps the navigator.mediaDevices object after load. Browsers
      // without media devices get one that always refuses.
      if (window.MediaDevices) {
        Object.defineProperty(MediaDevices.prototype, "getUserMedia", {
          configurable: true,
          value: refuse,
        });
      } else {
        Object.defineProperty(navigator, "mediaDevices", {
          configurable: true,
          value: { getUserMedia: refuse },
        });
      }
    });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Guji");
    const asked = () =>
      page.evaluate(() => (window as unknown as { cameraAsked: number }).cameraAsked);
    expect(await asked()).toBe(0);
    await page.evaluate(() => ((window as unknown as { samePage: boolean }).samePage = true));

    await page.getByRole("link", { name: t.dial.swipeUp }).click();
    const duration = await page
      .locator("[data-at]")
      .evaluate((el) => Number(el.getAnimations()[0]?.effect?.getTiming().duration ?? 0));
    expect(duration).toBeGreaterThan(300);
    await expect(page).toHaveURL(/\/add$/);
    await expect(page.getByRole("button", { name: t.addCoffee.store })).toBeVisible();
    // Asked once adding is under way (twice in dev mode, where React runs effects twice).
    await expect.poll(asked).toBeGreaterThan(0);

    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Guji");
    expect(await page.evaluate(() => (window as unknown as { samePage?: boolean }).samePage)).toBe(
      true,
    );
  });
});

test.describe("screen transitions", () => {
  test.skip(!process.env.CI, "prefetching, which the morphs rely on, only runs in production");

  test("the title morphs from the dial to the coffee's recipes", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "view-transition pseudo-elements are read via Chromium");
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/", { waitUntil: "networkidle" });

    const seen = page.evaluate(
      () =>
        new Promise<string[]>((resolve) => {
          const names = new Set<string>();
          const t0 = performance.now();
          const tick = () => {
            for (const a of document.getAnimations()) {
              const pe = (a.effect as KeyframeEffect | null)?.pseudoElement;
              if (pe?.startsWith("::view-transition-group")) names.add(pe);
            }
            if (performance.now() - t0 < 1000) requestAnimationFrame(tick);
            else resolve([...names]);
          };
          tick();
        }),
    );
    await page.getByRole("link", { name: t.dial.journal }).click();
    await expect(page).toHaveURL(new RegExp(`${GUJI_COFFEE}$`));
    expect(await seen).toContain(`::view-transition-group(coffee-${coffeeId("guji")})`);
    expect(errors).toEqual([]);
  });

  /** The view-transition parts moved from script during the next second. */
  const moving = (page: Page) =>
    page.evaluate(
      () =>
        new Promise<string[]>((resolve) => {
          const seen = new Set<string>();
          const t0 = performance.now();
          const tick = () => {
            for (const a of document.getAnimations()) {
              const pe = (a.effect as KeyframeEffect | null)?.pseudoElement;
              if (pe && a.playState === "running" && !(a instanceof CSSAnimation)) seen.add(pe);
            }
            if (performance.now() - t0 < 1000) requestAnimationFrame(tick);
            else resolve([...seen]);
          };
          tick();
        }),
    );

  // Every trip, not just the first: see lib/choreography.ts for what WebKit does with CSS ones.
  test("the dial sinks and rises again on every trip to a coffee's journal", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    for (let trip = 1; trip <= 2; trip++) {
      let seen = moving(page);
      await page.getByRole("link", { name: t.dial.journal }).click();
      await expect(page).toHaveURL(new RegExp(`${GUJI_COFFEE}$`));
      expect(await seen, `trip ${trip}, out`).toContain("::view-transition-old(dial)");
      seen = moving(page);
      await page.getByRole("link", { name: t.journal.back }).click();
      await expect(page).toHaveURL(/\/$/);
      expect(await seen, `trip ${trip}, back`).toContain("::view-transition-new(dial)");
    }
  });

  test("to the profile and back, the dial moves with its screen", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    for (let trip = 1; trip <= 2; trip++) {
      for (const [name, url] of [
        [t.dial.openProfile, /\/profile$/],
        [t.profile.back, /\/$/],
      ] as const) {
        const seen = moving(page);
        await page.getByRole("link", { name }).click();
        await expect(page).toHaveURL(url);
        const parts = (await seen).filter((p) => /^::view-transition-(old|new)\(/.test(p));
        expect(parts.some((p) => p.includes("-new("))).toBe(true);
        expect(parts.filter((p) => p.includes("(dial)"))).toEqual([]);
      }
    }
  });

  test("the dial's fade to another order plays once, not on each return", async ({ page }) => {
    // Not saved: the other tests read this account's dial at the same time.
    await page.route("**/*", (route) =>
      route.request().method() === "POST" ? route.abort() : route.fallback(),
    );
    await page.goto("/", { waitUntil: "networkidle" });
    const order = page.getByRole("group", { name: t.dial.sort });
    const fades = () =>
      page.evaluate(
        () =>
          document
            .getAnimations()
            .filter((a) => a instanceof CSSAnimation && a.animationName.endsWith("reorder-in"))
            .length,
      );
    await order.getByRole("button", { name: t.dial.orders.roaster }).click();
    await expect.poll(fades).toBeGreaterThan(0);
    await expect(page.locator("[data-reordered]")).toHaveCount(0);

    await page.getByRole("link", { name: t.dial.openProfile }).click();
    await page.getByRole("link", { name: t.profile.back }).click();
    await expect(order).toBeVisible();
    expect(await fades()).toBe(0);
  });
});
