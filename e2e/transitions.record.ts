import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { recipeId } from "../scripts/seed-ids";
import { GUJI, GUJI_CUP, SIGNED_OUT } from "./routes";
import { t } from "./text";

/**
 * Films every screen-to-screen transition (`npm run record:transitions`, see
 * playwright.record.config.ts) into recordings/transitions/: one MP4 per transition, built from
 * every frame Chrome painted (CDP screencast, real timing, 60 fps output), all.mp4 with every
 * clip in a row, an index.html to watch them side by side (also slowed down), and report.json.
 *
 * Measured per clip, from the tap: when the screen first changed, when the view transition
 * started and how long it ran (or why it was skipped), the Web Animations it ran (the lift
 * gesture), and the frames that took longer than 25 ms (a dropped frame at 60 Hz).
 */

const OUT = "recordings/transitions";
const SLOW_FRAME = 25;

interface Clip {
  n: number;
  slug: string;
  from: string;
  to: string;
  how: string;
  file: string;
  /** ms from the tap (the page's input event, or the call when there is none: browser back). */
  firstChange: number | null;
  transitions: { start: number; ready?: number; end?: number; skipped?: string; types: string[] }[];
  animations: { start: number; end?: number }[];
  /**
   * Blank screen mid-transition: how far the picture got brighter (paper showing through) than
   * both the screen before the tap and the screen it settled on, in luma levels (0–255; above
   * ~4 shows), and for how long.
   */
  flash: { peak: number; ms: number };
  slowFrames: number;
  longestFrame: number;
  fullLoad: boolean;
}

const clips: Clip[] = [];

/** Notes every input, view transition, Web Animation and painted frame, in epoch ms. */
function instrument() {
  const w = window as unknown as Record<string, unknown[]>;
  const now = () => performance.timeOrigin + performance.now();
  w.__frames = [];
  w.__vts = [];
  w.__anims = [];
  w.__inputs = [];
  // When the tap reaches the page: Playwright's click first waits for the target to hold still
  // over a few frames, which on a slow page (software WebGL) is hundreds of ms of its own.
  for (const type of ["pointerdown", "keydown"]) {
    addEventListener(type, () => w.__inputs.push(now()), { capture: true });
  }
  const tick = (ts: number) => {
    w.__frames.push(performance.timeOrigin + ts);
    if (w.__frames.length > 4000) w.__frames.splice(0, 2000);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  const start = Document.prototype.startViewTransition;
  if (start) {
    Document.prototype.startViewTransition = function (this: Document, arg?: unknown) {
      const types =
        arg && typeof arg === "object" && "types" in arg
          ? [...((arg as { types?: Iterable<string> }).types ?? [])]
          : [];
      const rec: Record<string, unknown> = { start: now(), types };
      w.__vts.push(rec);
      const vt = start.call(this, arg as never);
      vt.ready.then(
        () => (rec.ready = now()),
        (e: unknown) => (rec.skipped = String((e as Error)?.message ?? e)),
      );
      vt.finished.then(
        () => (rec.end = now()),
        () => (rec.end = now()),
      );
      return vt;
    } as typeof Document.prototype.startViewTransition;
  }

  const animate = Element.prototype.animate;
  Element.prototype.animate = function (this: Element, ...args: Parameters<Element["animate"]>) {
    const a = animate.apply(this, args);
    const rec: Record<string, unknown> = { start: now() };
    w.__anims.push(rec);
    a.finished.then(
      () => (rec.end = now()),
      () => (rec.end = now()),
    );
    return a;
  };
}

test.beforeAll(() => {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
});

test.beforeEach(async ({ context }) => {
  await context.addInitScript(instrument);
});

test.afterAll(() => {
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(clips, null, 2)}\n`);
  writeFileSync(join(OUT, "index.html"), gallery(clips));
  supercut(clips);
  console.table(
    clips.map((c) => ({
      clip: `${c.n} ${c.from} → ${c.to}`,
      "first change": c.firstChange,
      "vt start": c.transitions[0]?.start ?? "",
      "vt length": span(c.transitions[0]),
      skipped: c.transitions.find((v) => v.skipped)?.skipped?.slice(0, 40) ?? "",
      flash: c.flash.peak > 4 ? `${c.flash.peak} for ${c.flash.ms} ms` : "",
      "slow frames": c.slowFrames,
      longest: c.longestFrame,
    })),
  );
});

const span = (v?: { start: number; end?: number }) =>
  v?.end !== undefined ? Math.round(v.end - v.start) : null;

/** Every clip in order, each under a title bar, in one MP4 (all.mp4) to watch straight through. */
function supercut(all: Clip[]) {
  const font = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf";
  const dir = mkdtempSync(join(tmpdir(), "supercut-"));
  const parts = all.map((c, i) => {
    const title = join(dir, `${i}.txt`);
    writeFileSync(title, `${c.n}. ${c.from} → ${c.to}\n${c.how}`);
    const part = join(dir, `${i}.mp4`);
    const text = existsSync(font)
      ? `,drawtext=fontfile=${font}:textfile=${title}:x=12:y=10:fontsize=13:line_spacing=6:fontcolor=white`
      : "";
    execFileSync("ffmpeg", [
      ...["-y", "-loglevel", "error", "-i", join(OUT, c.file)],
      ...["-vf", `pad=iw:ih+56:0:56:color=0x191512${text},format=yuv420p`],
      ...["-c:v", "libx264", "-crf", "22", "-preset", "veryfast", "-r", "60", part],
    ]);
    return part;
  });
  writeFileSync(join(dir, "list.txt"), parts.map((p) => `file '${p}'`).join("\n"));
  execFileSync("ffmpeg", [
    ...["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(dir, "list.txt")],
    ...["-c", "copy", "-movflags", "+faststart", join(OUT, "all.mp4")],
  ]);
  rmSync(dir, { recursive: true, force: true });
}

/** Brightness per frame of a clip (ffmpeg signalstats): a blank, paper-only moment shows as a
 * spike above both ends. `tapAt`: seconds into the clip. */
function flashOf(file: string, tapAt: number): { peak: number; ms: number } {
  const out = execFileSync(
    "ffprobe",
    [
      ...["-v", "error", "-f", "lavfi", "-i", `movie=${file},signalstats`],
      ...["-show_entries", "frame_tags=lavfi.signalstats.YAVG", "-of", "csv=p=0"],
    ],
    { encoding: "utf8" },
  );
  // One value per frame; clips are encoded at a constant 60 fps.
  const rows = out
    .trim()
    .split("\n")
    .map((l, i) => [i / 60, Number(l)])
    .filter(([, y]) => Number.isFinite(y));
  const mean = (xs: number[][]) => xs.reduce((a, [, y]) => a + y, 0) / Math.max(1, xs.length);
  const before = mean(rows.filter(([time]) => time < tapAt));
  const after = mean(rows.slice(-12));
  const ceiling = Math.max(before, after);
  const since = rows.filter(([time]) => time >= tapAt);
  const peak = Math.max(0, ...since.map(([, y]) => y - ceiling));
  const ms = Math.round((since.filter(([, y]) => y > ceiling + 4).length * 1000) / 60);
  return { peak: Math.round(peak * 10) / 10, ms };
}

/** Frames → MP4 at 60 fps, each frame held for as long as it was on screen. */
function encode(frames: { data: string; t: number }[], stop: number, file: string) {
  const dir = mkdtempSync(join(tmpdir(), "transition-"));
  let list = "ffconcat version 1.0\n";
  frames.forEach((f, i) => {
    writeFileSync(join(dir, `${i}.jpg`), Buffer.from(f.data, "base64"));
    const next = frames[i + 1]?.t ?? stop;
    list += `file '${i}.jpg'\nduration ${Math.max(0.001, next - f.t).toFixed(4)}\n`;
  });
  list += `file '${frames.length - 1}.jpg'\n`;
  writeFileSync(join(dir, "list.txt"), list);
  execFileSync("ffmpeg", [
    ...["-y", "-loglevel", "error", "-f", "concat", "-safe", "0"],
    ...["-i", join(dir, "list.txt")],
    ...["-vf", "fps=60,scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p"],
    ...["-c:v", "libx264", "-crf", "20", "-preset", "veryfast", "-movflags", "+faststart"],
    file,
  ]);
  rmSync(dir, { recursive: true, force: true });
}

/**
 * Films one transition: the screen at rest, the tap (`act`), then until `until` holds and
 * `settle` ms more.
 */
async function film(
  page: Page,
  meta: { slug: string; from: string; to: string; how: string },
  act: () => Promise<unknown>,
  { until, settle = 1200 }: { until?: () => Promise<unknown>; settle?: number } = {},
) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(500); // prefetches done, as for someone who just looked at the screen
  const n = clips.length + 1;
  const file = `${String(n).padStart(2, "0")}-${meta.slug}.mp4`;

  const cdp = await page.context().newCDPSession(page);
  const frames: { data: string; t: number }[] = [];
  cdp.on("Page.screencastFrame", (f) => {
    frames.push({ data: f.data, t: f.metadata.timestamp ?? Date.now() / 1000 });
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 85, everyNthFrame: 1 });
  // Filming only once frames come in (the first screencast of a page can take a second).
  for (let i = 0; i < 60 && !frames.length; i++) await page.waitForTimeout(50);
  await page.waitForTimeout(400);

  // Two clocks: the page's (performance.timeOrigin + now(), monotonic) for what the page notes,
  // the wall clock for the screencast. They drift apart (by seconds under WSL), so never mixed.
  const [origin, pageT0] = await page.evaluate(() => [
    performance.timeOrigin,
    performance.timeOrigin + performance.now(),
  ]);
  const t0 = Date.now();
  await act();
  if (until) await until();
  await page.waitForTimeout(settle);
  const stop = Date.now() / 1000;
  await cdp.send("Page.stopScreencast");
  await cdp.detach();

  const data = await page.evaluate((from) => {
    const w = window as unknown as Record<string, unknown[]>;
    return {
      origin: performance.timeOrigin,
      frames: (w.__frames as number[]).filter((x) => x >= from),
      inputs: (w.__inputs as number[]).filter((x) => x >= from),
      vts: (w.__vts as Record<string, unknown>[]).filter((v) => (v.start as number) >= from - 5),
      anims: (w.__anims as Record<string, unknown>[]).filter(
        (a) => (a.start as number) >= from - 5,
      ),
    };
  }, pageT0);
  // The tap, on both clocks: the page's input event, and the wall-clock instant it stands for.
  const tap = data.inputs[0] ?? pageT0;
  const tapWall = t0 + (tap - pageT0);
  const rel = (x?: unknown) => (typeof x === "number" ? Math.round(x - tap) : undefined);
  const ends = [
    ...data.vts.map((v) => v.end as number | undefined),
    ...data.anims.map((a) => a.end as number | undefined),
  ].filter((x): x is number => typeof x === "number");
  const windowEnd = Math.max(tap + 600, ...ends) + 150;
  const deltas = data.frames
    .filter((x) => x >= tap && x <= windowEnd)
    .map((x, i, all) => (i ? x - all[i - 1] : 0))
    .slice(1);
  const first = frames.find((f) => f.t * 1000 > tapWall + 4);

  if (frames.length) encode(frames, stop, join(OUT, file));
  const tapAt = frames.length ? tapWall / 1000 - frames[0].t : 0;
  clips.push({
    n,
    ...meta,
    file,
    firstChange: first ? Math.round(first.t * 1000 - tapWall) : null,
    transitions: data.vts.map((v) => ({
      start: rel(v.start)!,
      ready: rel(v.ready),
      end: rel(v.end),
      skipped: v.skipped as string | undefined,
      types: v.types as string[],
    })),
    animations: data.anims.map((a) => ({ start: rel(a.start)!, end: rel(a.end) })),
    flash: frames.length ? flashOf(join(OUT, file), tapAt) : { peak: 0, ms: 0 },
    slowFrames: deltas.filter((d) => d > SLOW_FRAME).length,
    longestFrame: Math.round(Math.max(0, ...deltas)),
    fullLoad: data.origin !== origin,
  });
}

const href = (id: string) => `/recipe/${recipeId(id)}`;
const visible = (page: Page, selector: string): Locator =>
  page.locator(`${selector}:visible`).first();
const heading = (page: Page) => page.getByRole("heading", { level: 1 });

const row = (page: Page) =>
  page
    .getByRole("region", { name: t.recipes.list })
    .locator(`a[href="${href("guji-1")}"]`)
    .click();

test("dial, a coffee's journal, a cup, its advice", async ({ page }) => {
  await page.goto("/");
  await expect(heading(page)).toHaveText("Guji");

  await film(
    page,
    { slug: "dial-to-journal", from: "Dial", to: "Coffee's journal", how: t.dial.journal },
    () => page.getByRole("link", { name: t.dial.journal }).click(),
    { until: () => page.waitForURL(/\/coffee\//) },
  );
  await film(
    page,
    { slug: "journal-to-advice", from: "Coffee's journal", to: "A cup's advice", how: "ticket" },
    () => visible(page, `main a[href="${GUJI_CUP}"]`).click(),
    { until: () => page.waitForURL(/\/tasting\//) },
  );
  await film(
    page,
    {
      slug: "advice-to-journal",
      from: "A cup's advice",
      to: "Coffee's journal",
      how: t.advice.back,
    },
    () => page.getByRole("link", { name: t.advice.back }).click(),
    { until: () => page.waitForURL(/\/coffee\/[^/]+$/) },
  );
  await film(
    page,
    { slug: "journal-to-taste", from: "Coffee's journal", to: "New cup", how: t.journal.write },
    () => page.getByRole("link", { name: t.journal.write }).click(),
    { until: () => page.waitForURL(/\/taste$/) },
  );
  await film(
    page,
    { slug: "taste-to-journal", from: "New cup", to: "Coffee's journal", how: t.tasting.cancel },
    () => page.getByRole("link", { name: t.tasting.cancel }).click(),
    { until: () => page.waitForURL(/\/coffee\/[^/]+$/) },
  );
  await film(
    page,
    { slug: "journal-to-dial", from: "Coffee's journal", to: "Dial", how: t.journal.back },
    () => page.getByRole("link", { name: t.journal.back }).click(),
    { until: () => page.waitForURL(/\/$/) },
  );
});

test("the recipes, guided mode, writing", async ({ page }) => {
  await page.goto("/recipes");
  await expect(heading(page)).toHaveText(t.recipes.heading);
  await film(
    page,
    { slug: "recipes-to-play", from: "Recipes", to: "Guided mode", how: "row" },
    () => row(page),
    { until: () => page.waitForURL(/\/recipe\/[^/]+$/), settle: 1500 },
  );
  await film(
    page,
    { slug: "play-to-recipes-close", from: "Guided mode", to: "Recipes", how: t.play.quit },
    () => page.getByRole("link", { name: t.play.quit }).click(),
    { until: () => page.waitForURL(/\/recipes$/) },
  );
  await film(
    page,
    { slug: "recipes-to-play-again", from: "Recipes", to: "Guided mode (again)", how: "row" },
    () => row(page),
    { until: () => page.waitForURL(/\/recipe\/[^/]+$/), settle: 1500 },
  );
  // Scrolled to the end first (not filmed): « Terminer » sits after the last step.
  await page
    .locator(`[aria-label="${t.play.list}"]:visible`)
    .evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
  await page.waitForTimeout(800);
  await film(
    page,
    { slug: "play-to-recipes-finish", from: "Guided mode", to: "Recipes", how: t.play.finish },
    () => page.getByRole("button", { name: t.play.finish }).click(),
    { until: () => page.waitForURL(/\/recipes$/) },
  );
  await film(
    page,
    { slug: "recipes-to-write", from: "Recipes", to: "Writing", how: t.recipes.write },
    () => page.getByRole("link", { name: t.recipes.write }).click(),
    { until: () => page.waitForURL(/\/write$/) },
  );
  await film(
    page,
    { slug: "write-to-recipes", from: "Writing", to: "Recipes", how: t.edit.cancel },
    () => page.getByRole("link", { name: t.edit.cancel }).click(),
    { until: () => page.waitForURL(/\/recipes$/) },
  );
});

test("guided mode's pencil: writing from a recipe", async ({ page }) => {
  await page.goto(GUJI);
  await expect(heading(page)).toBeVisible();
  await film(
    page,
    { slug: "play-to-edit", from: "Guided mode", to: "Writing from it", how: t.recipe.write },
    () => page.getByRole("link", { name: t.recipe.write }).click(),
    { until: () => page.waitForURL(/\/edit$/) },
  );
  await film(
    page,
    { slug: "edit-to-play", from: "Writing from it", to: "Guided mode", how: t.edit.cancel },
    () => page.getByRole("link", { name: t.edit.cancel }).click(),
    { until: () => page.waitForURL(/\/recipe\/[^/]+$/), settle: 1500 },
  );
});

test("profile, the recipes, small gear, the equipment card", async ({ page }) => {
  await page.goto("/");
  await expect(heading(page)).toHaveText("Guji");
  await film(
    page,
    { slug: "dial-to-profile", from: "Dial", to: "Profile", how: t.dial.openProfile },
    () => page.getByRole("link", { name: t.dial.openProfile }).click(),
    { until: () => page.waitForURL(/\/profile$/) },
  );
  await film(
    page,
    { slug: "profile-to-recipes", from: "Profile", to: "Recipes", how: t.profile.recipes },
    () => page.getByRole("link", { name: new RegExp(t.profile.recipes) }).click(),
    { until: () => page.waitForURL(/\/recipes$/) },
  );
  await row(page);
  await page.waitForURL(/\/recipe\/[^/]+$/);
  await page.waitForTimeout(1500);
  await film(
    page,
    { slug: "play-to-recipes-back", from: "Guided mode", to: "Recipes", how: "browser back" },
    () => page.goBack(),
    { until: () => page.waitForURL(/\/recipes$/) },
  );
  await film(
    page,
    { slug: "recipes-to-profile", from: "Recipes", to: "Profile", how: t.recipes.back },
    () => page.getByRole("link", { name: t.recipes.back }).click(),
    { until: () => page.waitForURL(/\/profile$/) },
  );
  await film(
    page,
    { slug: "profile-to-kit", from: "Profile", to: "Small gear", how: t.profile.kit },
    () => page.getByRole("link", { name: new RegExp(t.profile.kit) }).click(),
    { until: () => page.waitForURL(/\/profile\/kit$/) },
  );
  await film(
    page,
    { slug: "kit-to-profile", from: "Small gear", to: "Profile", how: t.kit.back },
    () => page.getByRole("link", { name: t.kit.back }).click(),
    { until: () => page.waitForURL(/\/profile$/) },
  );
  await film(
    page,
    {
      slug: "profile-to-equipment",
      from: "Profile",
      to: "Equipment card",
      how: t.profile.addPhoto,
    },
    () => page.getByRole("link", { name: t.profile.addPhoto }).click(),
    { until: () => page.waitForURL(/\/profile\/add$/) },
  );
  await film(
    page,
    { slug: "equipment-to-profile", from: "Equipment card", to: "Profile", how: t.common.close },
    () => page.getByRole("link", { name: t.common.close }).click(),
    { until: () => page.waitForURL(/\/profile$/) },
  );
  await film(
    page,
    { slug: "profile-to-dial", from: "Profile", to: "Dial", how: t.profile.back },
    () => page.getByRole("link", { name: t.profile.back }).click(),
    { until: () => page.waitForURL(/\/$/) },
  );
});

test("lifting the dial to add a coffee, and dropping it back", async ({ page }) => {
  await page.goto("/");
  await expect(heading(page)).toHaveText("Guji");
  const hint = page.getByRole("link", { name: t.dial.swipeUp });

  const box = (await hint.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await film(
    page,
    { slug: "dial-to-add-drag", from: "Dial", to: "Add a coffee", how: "drag up" },
    async () => {
      await page.mouse.move(x, y);
      await page.mouse.down();
      for (let d = 12; d <= 324; d += 12) {
        await page.mouse.move(x, y - d);
        await page.waitForTimeout(16);
      }
      await page.mouse.up();
    },
    { until: () => page.waitForURL(/\/add$/) },
  );

  const close = page.getByRole("link", { name: t.common.close });
  const top = (await close.boundingBox())!;
  const [cx, cy] = [top.x + top.width + 120, top.y + top.height / 2];
  await film(
    page,
    { slug: "add-to-dial-drag", from: "Add a coffee", to: "Dial", how: "drag down" },
    async () => {
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      for (let d = 12; d <= 324; d += 12) {
        await page.mouse.move(cx, cy + d);
        await page.waitForTimeout(16);
      }
      await page.mouse.up();
    },
    { until: () => page.waitForURL(/\/$/) },
  );
  await film(
    page,
    { slug: "dial-to-add-tap", from: "Dial", to: "Add a coffee", how: t.dial.swipeUp },
    () => hint.click(),
    { until: () => page.waitForURL(/\/add$/) },
  );
  await film(
    page,
    { slug: "add-to-dial-close", from: "Add a coffee", to: "Dial", how: t.common.close },
    () => close.click(),
    { until: () => page.waitForURL(/\/$/) },
  );
  await hint.click();
  await page.waitForURL(/\/add$/);
  await film(
    page,
    { slug: "add-to-dial-back", from: "Add a coffee", to: "Dial", how: "browser back" },
    () => page.goBack(),
    { until: () => page.waitForURL(/\/$/) },
  );
});

test("the browser's back and forward", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: t.dial.journal }).click();
  await page.waitForURL(/\/coffee\//);
  await visible(page, `main a[href="${GUJI_CUP}"]`).click();
  await page.waitForURL(/\/tasting\//);

  await film(
    page,
    {
      slug: "advice-to-journal-back",
      from: "A cup's advice",
      to: "Coffee's journal",
      how: "browser back",
    },
    () => page.goBack(),
    { until: () => page.waitForURL(/\/coffee\/[^/]+$/) },
  );
  await film(
    page,
    { slug: "journal-to-dial-back", from: "Coffee's journal", to: "Dial", how: "browser back" },
    () => page.goBack(),
    { until: () => page.waitForURL(/\/$/) },
  );
  await film(
    page,
    {
      slug: "dial-to-journal-forward",
      from: "Dial",
      to: "Coffee's journal",
      how: "browser forward",
    },
    () => page.goForward(),
    { until: () => page.waitForURL(/\/coffee\//) },
  );
});

test.describe("someone new", () => {
  test.use(SIGNED_OUT);

  test("signs in, names themself, adds a coffee, writes, adds a machine, signs out", async ({
    page,
  }) => {
    const email = `e2e-rec-${randomUUID().slice(0, 8)}@cafeotheque.test`;
    await page.goto("/sign-in");
    await page.getByLabel(t.signIn.email).fill(email);
    await film(
      page,
      { slug: "signin-to-mailbox", from: "Sign-in", to: "Mailbox step", how: t.signIn.send },
      () => page.getByRole("button", { name: t.signIn.send }).click(),
      { until: () => expect(heading(page)).toHaveText(t.signIn.mailbox) },
    );
    await page.getByLabel(t.signIn.code).fill(await codeSentTo(email));
    await film(
      page,
      { slug: "mailbox-to-welcome", from: "Mailbox step", to: "Welcome", how: t.signIn.enter },
      () => page.getByRole("button", { name: t.signIn.enter }).click(),
      { until: () => page.waitForURL(/\/welcome$/) },
    );
    await page.getByLabel(t.welcome.firstName).fill("Rémi");
    await film(
      page,
      { slug: "welcome-to-dial", from: "Welcome", to: "Dial (empty)", how: t.welcome.open },
      () => page.getByRole("button", { name: t.welcome.open }).click(),
      { until: () => expect(heading(page)).toHaveText(t.dial.emptyTitle) },
    );

    await page.getByRole("link", { name: t.dial.swipeUp }).click();
    await page.getByRole("button", { name: t.addCoffee.modes.manual, exact: true }).click();
    await page.getByLabel(t.addCoffee.fields.name).fill("Yirgacheffe");
    await page.getByLabel(t.addCoffee.fields.country).fill("Ethiopia");
    await film(
      page,
      { slug: "add-to-dial-store", from: "Add a coffee", to: "Dial", how: t.addCoffee.store },
      () => page.getByRole("button", { name: t.addCoffee.store }).click(),
      { until: () => expect(heading(page)).toHaveText("Yirgacheffe"), settle: 1500 },
    );

    await page.goto("/recipes/write");
    await page.getByLabel(t.edit.titleLabel).fill("Yirga du matin");
    await film(
      page,
      {
        slug: "write-to-recipes-publish",
        from: "Writing",
        to: "Recipes",
        how: t.edit.publish,
      },
      () => page.getByRole("button", { name: t.edit.publish }).click(),
      { until: () => page.waitForURL(/\/recipes$/) },
    );

    await page.goto("/profile");
    await page.getByRole("link", { name: t.profile.addPhoto }).click();
    await page.getByRole("button", { name: t.addEquipment.noPhoto }).click();
    await page.getByLabel(t.addEquipment.type).selectOption("machine");
    await page.getByLabel(t.addEquipment.model).fill("Bambino");
    await film(
      page,
      {
        slug: "equipment-to-profile-place",
        from: "Equipment card",
        to: "Profile",
        how: t.addEquipment.place,
      },
      () => page.getByRole("button", { name: t.addEquipment.place }).click(),
      { until: () => page.waitForURL(/\/profile$/) },
    );
    await film(
      page,
      { slug: "profile-to-signin", from: "Profile", to: "Sign-in", how: t.profile.signOut },
      () => page.getByRole("button", { name: t.profile.signOut }).click(),
      { until: () => page.waitForURL(/\/sign-in/) },
    );
  });
});

/** Local Supabase's mail catcher (Mailpit): the code we were sent (as in auth.spec.ts). */
async function codeSentTo(email: string): Promise<string> {
  const mailpit = "http://127.0.0.1:54324/api/v1";
  for (let i = 0; i < 40; i++) {
    const query = encodeURIComponent(`to:"${email}"`);
    const list = await fetch(`${mailpit}/search?query=${query}`).then((r) => r.json());
    const id = list.messages?.[0]?.ID;
    if (id) {
      const msg = await fetch(`${mailpit}/message/${id}`).then((r) => r.json());
      const code = /\b(\d{6})\b/.exec(msg.Text ?? msg.HTML ?? "")?.[1];
      if (code) return code;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`no e-mail for ${email}`);
}

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** A page to watch every clip, with its numbers, at full speed or slowed down. */
function gallery(all: Clip[]): string {
  const cards = all
    .map((c) => {
      const vt = c.transitions[0];
      const vtText = !vt
        ? "no view transition"
        : vt.skipped
          ? `view transition skipped: ${vt.skipped}`
          : `view transition ${vt.types.join(", ") || "untyped"}: starts ${vt.start} ms, runs ${span(vt) ?? "?"} ms`;
      const anims = c.animations.length
        ? `${c.animations.length} animation(s), last ends ${Math.max(...c.animations.map((a) => a.end ?? 0))} ms`
        : "";
      const flags = [
        c.flash.peak > 4 ? `blank flash for ${c.flash.ms} ms (+${c.flash.peak})` : "",
        c.slowFrames
          ? `${c.slowFrames} slow frame(s), longest ${c.longestFrame} ms`
          : "no slow frame",
        c.fullLoad ? "full page load" : "",
      ].filter(Boolean);
      return `<figure>
  <video src="${c.file}" muted loop playsinline autoplay></video>
  <figcaption>
    <b>${c.n}. ${esc(c.from)} → ${esc(c.to)}</b>
    <span>${esc(c.how)}</span>
    <span>first change ${c.firstChange ?? "?"} ms · ${esc(vtText)}</span>
    ${anims ? `<span>${esc(anims)}</span>` : ""}
    <span>${esc(flags.join(" · "))}</span>
  </figcaption>
</figure>`;
    })
    .join("\n");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen transitions</title>
<style>
  :root { color-scheme: light; --paper: #ebe4d8; --ink: #191512; --muted: #6a6057; }
  body { margin: 0; padding: 16px; background: var(--paper); color: var(--ink);
    font: 13px/1.4 ui-monospace, monospace; }
  header { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center; margin-bottom: 16px; }
  h1 { font-size: 16px; margin: 0; }
  button { font: inherit; padding: 6px 10px; border: 1px solid var(--ink); background: none;
    border-radius: 999px; cursor: pointer; }
  button[aria-pressed="true"] { background: var(--ink); color: var(--paper); }
  main { display: grid; gap: 20px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 230px), 1fr)); }
  figure { margin: 0; }
  video { width: 100%; aspect-ratio: 390 / 844; background: #000; border-radius: 12px; }
  figcaption { display: grid; gap: 2px; margin-top: 6px; color: var(--muted); }
  figcaption b { color: var(--ink); }
</style>
</head>
<body>
<header>
  <h1>Screen transitions · ${all.length} clips</h1>
  <a href="all.mp4">All in one video</a>
  <span>Speed</span>
  ${[1, 0.5, 0.25].map((r) => `<button type="button" data-rate="${r}" aria-pressed="${r === 1}">${r}×</button>`).join("")}
</header>
<main>
${cards}
</main>
<script>
  for (const b of document.querySelectorAll("[data-rate]")) {
    b.addEventListener("click", () => {
      for (const o of document.querySelectorAll("[data-rate]")) o.setAttribute("aria-pressed", o === b);
      for (const v of document.querySelectorAll("video")) v.playbackRate = Number(b.dataset.rate);
    });
  }
</script>
</body>
</html>
`;
}
