import { readFileSync, writeFileSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// Supabase URL and keys for the seed + sign-in setup (CI writes this file from `supabase status`).
try {
  process.loadEnvFile(".env.local");
} catch {
  // no .env.local: the setup project will say what is missing
}

// E2E_PORT=3000 reuses a dev server you already have running.
const PORT = Number(process.env.E2E_PORT ?? 3100);
const isCI = !!process.env.CI;

// Locally the dev server for e2e builds into .next-e2e (see webServer below), and Next adds that
// folder's route types to the tsconfig it uses: give it its own, so tsconfig.json never changes.
const E2E_DIST = ".next-e2e";
if (!isCI) {
  const base = JSON.parse(readFileSync("tsconfig.json", "utf8")) as { include: string[] };
  const include = [...base.include, `${E2E_DIST}/types/**/*.ts`, `${E2E_DIST}/dev/types/**/*.ts`];
  writeFileSync(
    "tsconfig.e2e.json",
    `${JSON.stringify({ extends: "./tsconfig.json", include }, null, 2)}\n`,
  );
}

/**
 * E2E + visual checks at the mockup's size (390 × 844).
 * Locally reuses a running dev server; in CI runs the production build
 * (run `npm run build` first).
 */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : "list",
  // Visual references are the canvas renders (scripts/render-canvas.mjs), never written by tests.
  snapshotPathTemplate: "design/screens/{arg}{ext}",
  updateSnapshots: "none",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    // Seeds the local database and signs in the seed users (e2e/auth.setup.ts).
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "mobile-chromium",
      dependencies: ["setup"],
      use: {
        storageState: "e2e/.auth/antonin.json",
        ...devices["Desktop Chrome"],
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        locale: "fr-FR",
      },
    },
    // Safari engine at iPhone size. Runs in CI; locally set E2E_WEBKIT=1 once the system
    // libraries are installed (`sudo npx playwright install-deps webkit`).
    ...(isCI || process.env.E2E_WEBKIT
      ? [
          {
            name: "mobile-webkit",
            dependencies: ["setup"],
            // Visual references are Chromium renders of the canvas.
            testIgnore: /visual\.spec\.ts/,
            // Interaction tests assume the mockup's 390 × 844; layout.spec.ts sets its own phone
            // sizes (incl. iPhone 13 Safari's real 390 × 664), so it also covers WebKit there.
            use: {
              ...devices["iPhone 13"],
              storageState: "e2e/.auth/antonin.json",
              viewport: { width: 390, height: 844 },
              locale: "fr-FR",
            },
          },
        ]
      : []),
  ],
  webServer: {
    command: isCI ? `npm run start -- -p ${PORT}` : `npm run dev -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !isCI,
    // Barcode registry and Gemini answer with fixed data (src/lib/capture/vision.ts).
    // Locally, in a build folder of its own: Next refuses a second dev server on the same one,
    // and you may have `npm run dev` running already.
    env: {
      CAPTURE_FAKE: "1",
      // Photos are read for the seed's and most tests' accounts; those of @elsewhere.test ask.
      CAPTURE_ALLOWED_EMAILS: "@cafeotheque.test",
      ACCESS_REQUESTS_TO: "owner@cafeotheque.test",
      SMTP_HOST: "127.0.0.1",
      SMTP_PORT: "54325",
      SMTP_USER: "",
      SMTP_SENDER: "app@cafeotheque.test",
      ...(isCI ? {} : { NEXT_DIST_DIR: E2E_DIST }),
    },
    timeout: 120_000,
  },
});
