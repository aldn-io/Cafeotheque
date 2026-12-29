import { expect, test, type Page } from "@playwright/test";
import { typeBarcode, uploadPhoto } from "./capture-helpers";
import { GUJI, GUJI_WRITE } from "./routes";

/**
 * Each screen at 390 × 844 against the canvas render in design/screens/ (scripts/render-canvas.mjs).
 * Budgets are the share of pixels allowed to differ. Screens that intentionally depart from the
 * mockup get a wider budget and a reason.
 */
// Budgets ≈ 2× the share measured, at least 1 %, to absorb anti-aliasing between machines.
/**
 * Capture screens: the mockup shows their end state, reached here with the fake externals, whose
 * barcode digits, status line and graduation differ from the mockup's placeholders.
 */
const prepare = {
  label: async (page: Page) => {
    await typeBarcode(page);
    await page.getByRole("article").waitFor(); // the printed label
  },
  addEquipment: async (page: Page) => {
    await uploadPhoto(page);
    await page.getByRole("article").waitFor(); // the museum card
  },
};

const screens: {
  route: string;
  ref: string;
  budget: number;
  why?: string;
  prepare?: (page: Page) => Promise<void>;
}[] = [
  {
    route: "/",
    ref: "Main",
    budget: 0.07,
    why: "no nav pill but a swipe-up hint (2026-11-30); one stop per coffee from A to Z, index letters on the rim, the grind readout bigger with − / +, no DOSE / SORTIE / TEMPS (2026-12-01)",
  },
  // No "Detail": a recipe opens straight into guided mode.
  {
    route: GUJI,
    ref: "Minuteur",
    // Measured 1.4 %, the first step's text and the pencil.
    budget: 0.03,
    why: "a pencil next to the step count opens the editor (2026-12-03); « Moudre 18 g » without a setting (2026-12-29)",
  },
  {
    route: GUJI_WRITE,
    ref: "Ecrire",
    // Measured 12.4 %, all of it in the buttons' band.
    budget: 0.15,
    why: "placeholder uses --muted for contrast; « Garder pour moi » under « Publier pour tout le monde », which moves up a button's height (2026-12-04); no « POUR GUJI » chip, recipes are for any coffee, and no MOUTURE stepper (2026-12-29)",
  },
  {
    route: "/add",
    ref: "Ajouter",
    budget: 0.027,
    prepare: prepare.label,
  },
  {
    route: "/profile",
    ref: "Profil",
    // Measured 2.8 % in CI.
    budget: 0.055,
    why: "no nav pill: a back link on the label's line instead; a « Petit matériel » row, which moves the next ones down (2026-12-29)",
  },
  {
    route: "/profile/add",
    ref: "Equipement",
    budget: 0.01,
    prepare: prepare.addEquipment,
  },
];

test.describe("screens match the canvas", () => {
  for (const s of screens) {
    test(`${s.ref} (${s.route})`, async ({ page }) => {
      await page.goto(s.route);
      await s.prepare?.(page);
      await page.locator("h1").first().waitFor(); // screens stream in behind <Suspense>
      await page.evaluate(() => document.fonts.ready);
      // Freeze motion (steam loop, dial, label print) and hide the 3D cup: the canvas
      // reference has no cup (its three.js bundle is not part of the canvas files).
      await page.addStyleTag({
        content:
          "*,*::before,*::after{transition:none!important;animation:none!important}canvas{visibility:hidden!important}",
      });
      expect(await page.screenshot({ animations: "disabled" })).toMatchSnapshot(`${s.ref}.png`, {
        // VISUAL_REPORT=1 fails every screen to print its real diff ratio.
        maxDiffPixelRatio: process.env.VISUAL_REPORT ? 0 : s.budget,
      });
    });
  }
});
