# Ma caféothèque — Build plan

Source: `Ma caféothèque — Design handoff.md` + design canvas (7 screens, 390 × 844).
Folder is empty today: no repo, no code. This plan covers stack, data, routes, phases, and the decisions still open.

---

## 1. Stack (recommended)

| Layer | Choice | Why |
| --- | --- | --- |
| App | **Next.js (App Router) + React + TypeScript strict** | Server routes keep the Gemini API key secret; server components for data; one deploy. |
| Styling | **CSS Modules + `tokens.css`** (CSS custom properties) | Handoff asks for tokens as CSS variables; mockup is pixel-precise, utility classes add little. |
| Fonts | `next/font/google`: Instrument Serif (italic 400), JetBrains Mono (400/500), Inter (400/500/600) | Self-hosted at build, no layout shift. |
| Backend | **Supabase**: Postgres + Auth (SSO) + Storage + Row Level Security | Shared coffee base + shared recipes + per-user equipment map cleanly onto RLS. |
| 3D | `three` from npm, plain (no R3F), dynamic import on the brew route only | Port of the procedural cup is direct; keeps three out of other bundles. |
| Drag & drop | `@dnd-kit/sortable` | Keyboard-accessible reordering on La portée. |
| Barcode | `barcode-detector` polyfill (native `BarcodeDetector` where present, zxing-wasm fallback) | iOS Safari has no native BarcodeDetector. |
| Registry | Open Food Facts product API by barcode | Free, open. Coverage of specialty roasters likely thin → photo fallback matters. |
| AI | Gemini API, server-only, image input + structured outputs (JSON Schema from Zod). Models: see §1b | Two calls: read a bag label, identify an appliance. |
| Transitions | View Transitions API (see §4b) | Shared-element morphs between screens, no animation library. |
| Tests | Vitest (pure logic), Playwright (flows + screenshots at 390 × 844), axe-core | Visual diff against canvas exports. |
| Hosting | Vercel + Supabase cloud; PWA manifest | Camera needs HTTPS; installable on phone home screen. |

## 1b. Gemini model per task

Gemini replaced Claude on 2026-12-15; the phases below were written before.

| Task | Model | Why |
| --- | --- | --- |
| Read a bag label (PHOTO tab), normalise a registry record | `gemini-3.5-flash-lite` ($0.30 / $2.50 per MTok) | OCR + field extraction; frequent. Thinking `low`. |
| Identify an appliance (Le cartel) | `gemini-3.8-flash` ($0.75 / $3.75 per MTok, double from 2027-01-01) | Harder: must tell close models apart (e.g. Bambino vs Bambino Plus) and know the grinder's graduation; rare. Thinking `medium`. |

- Model IDs live in env vars (`GEMINI_MODEL_BAG`, `GEMINI_MODEL_EQUIPMENT`) so either can move without a code change.
- The Interactions API over `fetch`, no SDK (`src/lib/capture/gemini.ts`), with `store: false`. Without billing on the Google project, Google may use the photos to improve its products.
- Nullable fields: an incomplete reading opens the manual form prefilled with what was found. The user always confirms the label before it is saved.
- Appliance graduation is a suggestion only: the cartel's Graduation row is always editable, and the dial uses what the user confirms.
- Before launch: a small eval (≈ 20 real bag photos, 10 appliance photos) scored field by field.

---

## 2. Data model (Postgres)

```
profiles        id (= auth.users.id), first_name, units ('g'), lang ('fr'),
                dial_order ('name'|'roaster', since 2026-12-01), created_at
equipment       id, user_id, type ('machine'|'grinder'|'scale'|'kettle'|'other'),
                brand, model, shelf_slot, source ('photo'|'manual'; 'claude' before 2026-12-15),
                grind_scale jsonb  -- grinders only: { min, max, step, major_every, label }
coffees         id, barcode (unique, nullable), name, region and country ("" when not known), roaster, roast ('claire'|'moyenne'|'foncée'),
                process, weight_g, photo_path, source ('registry'|'photo'|'manual'), created_by   -- shared
user_coffees    user_id, coffee_id, num (N° in the user's collection), short_code (2 letters),
                grind (my setting for it, since 2026-12-01; null: bought pre-ground, since 2026-12-15), added_at,
                stars (1–5, mine only), roasted_on   -- since 2026-12-29
tastings        id, user_id, coffee_id, brewed_on, verdict ('bad'|'fair'|'good'), grind (null: pre-ground),
                dose_g (whole grams), yield_g, time_s (null: not weighed, not timed), taste, flow, puck, moisture, note   -- a cup in my journal, since 2026-12-29
kits            user_id, wdt, leveler, puck_screen, basket_mm, basket_size, basket_g, basket_wall
                -- one row per user, since 2026-12-29; null: never answered
recipes         id, num (one numbering for all), coffee_id (null since 2026-12-29: no longer tied to a coffee), author_id, title, machine,   -- label snapshotted, shared
                grinder, grinder_scale, grind (unused since 2026-12-29: a recipe gives no grind), dose_g, yield_g, time_s, preinfusion_s,
                published_at (null: kept for the author), created_at
recipe_steps    id, recipe_id, position, kind ('step'|'extra'|'note'),
                at_s (nullable), time_label, label, note, extra_object ('chocolate'|null),
                cup_override jsonb (nullable)
recipe_ratings  recipe_id, user_id, stars (1–5), rated_at          -- since 2026-12-03
recipe_brews    recipe_id, user_id, brewed_at   -- guided mode finished, one row per person
```

RLS: `coffees`, `recipes`, `recipe_steps` readable by every signed-in user, writable by author; `equipment`, `user_coffees`, `tastings`, `kits`, `profiles` owner-only. `recipe_ratings` and `recipe_brews` owner-only (a rating only on someone else's published recipe); the lists read totals through `recipe_stats()`.

## 3. Domain logic (pure TS, unit-tested first)

- `lib/dial.ts` — one stop per coffee (since 2026-12-01): `dialOrder` (A to Z, then N°), `indexLetter`, `nudgeGrind` (the − / +), `markerAngle(k)` / `dialRotation(k)` (26° apart), `indexAt`, `detent` (notchy turning), `rimTicks` (the index letter where a new one starts, notches between), `nearPointer` (only the visible arc is drawn). The mockup placed markers at their grind (7°/unit), which made coffees on the same setting collide.
- `lib/cup.ts` — `cupStates(steps)` generalising the handoff table (prep → 0 %, shot start → ~14 %, interpolate to 90 % at the last step; crema follows fill; steam ramps on last steps; `extra_object` adds the chocolate, which melts across extraction). `cup_override` wins when set. Frame-time spring: `stepSpring(state, target, dt)`.
- `lib/recipe.ts` — ratio `« 1:2,0 »` (fr-FR comma), time labels, a recipe's name and list line (the extraction curve went with the recipe sheet, 2026-12-03).
- `lib/format.ts` — fr-FR number/units helpers.
- `lib/advice.ts` — `advise(cup, context)`: what to change after a cup, from fixed rules (no AI). `lib/kit.ts` — portafilter diameter from the machine's model, dose range of a basket. `lib/journal.ts` — a cup and its advice in words.

## 4. Routes

| Route | Screen |
| --- | --- |
| `/` | Le cadran (the dial) |
| `/coffee/[id]` | Le carnet: my stars for a coffee, what to try next, my cups (not in mockup, 2026-12-29; its recipes before that) |
| `/coffee/[id]/taste` | Noter une tasse: verdict, taste, settings, flow, puck |
| `/tasting/[id]` | Le conseil for a cup, after a question about my gear when the answer matters |
| `/recipe/[id]` | Jouer la partition (guided mode; no recipe sheet since 2026-12-03, `/recipe/[id]/play` redirects here) |
| `/recipe/[id]/edit` | Écrire ma partition (my own in place, or a new one prefilled from `[id]`) |
| `/add` | L'étiquette (add a coffee: code / photo / manual) |
| `/profile` | Le comptoir (the counter) |
| `/profile/add` | Le cartel (add equipment) |
| `/profile/kit` | Petit matériel: WDT, self-levelling tamper, puck screen, portafilter (not in mockup) |
| `/recipes` | Les partitions: everyone's and mine, whatever the coffee (not in mockup) |
| `/recipes/write` | Écrire ma partition from scratch |
| `/sign-in`, `/welcome` | Sign-in, first name (not in mockup) |
| `api/identify-equipment`, `api/read-bag` | Claude calls (POST image → JSON) |

## 4b. Screen transitions

Same physical language as the screens: objects carry over from one screen to the next instead of the page swapping. Built on the **View Transitions API** with `view-transition-name` on shared elements; the browser morphs position, size and radius between the two DOMs.

**Implementation**
- Decided at P0: React 19.3 `<ViewTransition>` + `<Link transitionTypes={['nav-forward' | 'nav-back']}>`, which Next 16 App Router supports with no config. Page-level slide wrappers go in each `page.tsx` (not the layout). Shared elements use `share="morph"` + `default="none"`; a block that sits at the same place on both screens uses `share="hold"` (no blur: it stays put).
- One `lib/transitions.ts`: names, durations, easing. Easing everywhere = dial's `cubic-bezier(.2,.8,.2,1)`. Durations 280–450 ms.
- Direction: `data-nav="forward|back"` on `<html>` set before each navigation; CSS picks slide direction from it, so Back plays the reverse.
- Unique names only: a name may appear once per page (e.g. `coffee-title-<id>`), else the transition is skipped.
- iOS swipe-back already animates: skip ours when `PopStateEvent.hasUAVisualTransition` is true (no double animation).
- Slides: the new screen fades in from the first frame over the old one, which stays opaque until covered, so the paper never shows between them. Morphs are layered above the screens (`z-index`). Without a direction (content streamed in after the navigation), a screen rises 16 px into place (`reveal`); never on page load, where React would hold the first paint and the screen would ignore taps until the rise is over (the server renders no enter).
- A Server Action that redirects gets its direction from `lib/directed.ts` (types added before the action is sent; Next's replay of the redirect is dropped), so publish, « Poser », the sign-in code and the welcome name slide like links. Back links and links into forms are prefetched in full, so the slide lands on content, not on a blank fallback.
- Screens that only enter or only leave (slides, `reveal`, `cover`, the dial sinking) are moved from script, not CSS (2026-12-04, `lib/choreography.ts`, run from `<ViewTransition onEnter / onExit>`): Safari 26 attaches CSS animations on an enter-only or exit-only view-transition pseudo-element to the wrong side from the second transition on, so screens swapped at once and the dial never sank. Paired names (morphs, held blocks) keep their CSS. `e2e/interactions.spec.ts` checks the dial's animations run on every trip.
- `prefers-reduced-motion`: every transition becomes a 150 ms cross-fade.
- No support → instant navigation, nothing breaks.

**Choreography per link**

| From → To | Shared element(s) | Rest of the screen |
| --- | --- | --- |
| Cadran ⇄ Le carnet | Held in place (2026-12-04, owner's request): the top row (brand and avatar ⇄ « ← CADRAN » and the grind) and the coffee block (country · N°, name, roaster) sit at the same heights on both screens, size tiers included (`e2e/layout.spec.ts`), and do not move | The dial sinks below the fold; « LE CARNET » takes the place of the dial's link, the journal slides in |
| Le carnet → Noter une tasse → Le conseil | — | Directional slides. The advice replaces the form in the history, so back returns to the journal |
| Les partitions → Jouer (a row) | — | Directional slide. The 3D cup is built once the transition is over, then fades in (three.js fetched while the list is idle, `WarmCup`) |
| Jouer → Les partitions (✕ / Terminer) | — | Slides back; the cup holds still while leaving. « Terminer » leaves at once and the brew (with the rating chosen there) is saved behind it |
| Jouer → Écrire (pencil) | — | Directional slide |
| Cadran ⇄ Ajouter (swipe up / swipe down or ✕) | None: one page | Not a page change: the dial and L'étiquette are two views of the home page (`app/Home.tsx`), stacked as one surface. Dragging (up on the dial, down on L'étiquette's top bar or viewfinder) is a detent: 1:1, then heavier and heavier; at 34 % of the screen in finger travel it snaps ~32 px further (haptic tick, « LÂCHE POUR AJOUTER »), and back under it snaps back. Letting go latched, or flicking, sends it; otherwise it springs back. The move runs on the live screens from the finger's position (Web Animations), overshoots 10 px (lift) or bounces 14 px (drop) and settles; it starts on the next frame. The URL follows (`/add` via `history.pushState`), back drops back, `/add` opens on L'étiquette (`lib/lift.ts`) |
| Ajouter → Cadran (« Ranger ») | Label shrinks into the new marker on the dial; dial rotates to it | Stretch goal |
| Avatar → Profil (`/profile`) ⇄ ← CADRAN | — | Content slides horizontally (dial left, profile right), each screen in one piece: the dial moves apart from its screen only on the way to a coffee's journal and back (type `dial-sinks`). No nav pill since 2026-11-30 |
| Comptoir → Cartel | Dashed empty slot + « + » expand into the viewfinder | The ink card comes up over the profile, which holds still (type `cover`): paper and ink never cross-fade through grey |
| Cartel → Comptoir (✕ / « Poser ») | Museum card shrinks onto the shelf, new drawing stands up in the slot (stretch goal) | The card goes back down over the profile |

---

## 5. Phases

### P0 — Foundations ✅ (2026-11-29)
Done: Next 16.4.6 / React 19.3 scaffold, git, tokens + fonts, icons, transitions base CSS, Vitest, Playwright (390 × 844, axe), Prettier, GitHub Actions CI, canvas files in `design/canvas/`, specimen at `/dev/tokens`. Deferred to P1: PNG exports of the canvas for screenshot diffs.

- `git init`, scaffold Next.js + TS strict, ESLint/Prettier, Vitest, Playwright.
- `styles/tokens.css` (all handoff tokens), global reset, fonts.
- Icon set: 2 px stroke line icons as React components (from canvas SVGs).
- Save canvas `*.dc.html` files under `design/canvas/` + PNG exports for visual comparison.
- **Done when:** blank app runs, tokens + fonts visible on a test page, CI runs lint + tests.

### P1 — Static screens on fixtures ✅ (2026-11-29)
Done: 7 routes on fixtures (`src/data/`, behind async `repo.ts`), shared components, dial / curve / recipe logic with unit tests, canvas renders in `design/screens/` (`scripts/render-canvas.mjs`), visual diff per screen (0.25–1.3 % pixels on mockup-faithful screens; Écrire 2.1 % for the placeholder contrast, Partition 3.4 % for the compact summary), axe clean on every route. Already working ahead of P2: dial selection + rotation, guided-mode mirror scroll and step counter, steppers + live ratio. Left for P2: snap fallback, 3D cup, transitions, drag & insertion rows, label animation.
- Shared components: `NavPill`, `IconButton`, `PrimaryButton`, `MonoLabel`, `Tag` (EXTRA), `Ticket` (notched), `LeaderRow` (dotted), `Viewfinder`, `Stepper`, `PaperLabel`.
- All 7 screens built from `fixtures.ts` holding the mockup's exact data.
- **Done when:** Playwright screenshots at 390 × 844 match canvas exports within tolerance.

### P2 — Interactions ✅ (2026-11-29, real-device check pending)
Done:
- **Dial:** markers, ← →, keyboard (←/→/Home/End, focus follows), and turning the dial by hand: drag rotates it, release snaps to the nearest coffee, the readout shows the grind under the pointer.
- **Guided mode:** scroll-snap with a 140 ms JS fallback, the light copy follows the scroll, step counter is live for screen readers, and the list is keyboard-scrollable.
- **3D cup:** `three` 0.187 from npm in `src/components/cup/`, loaded on demand (544 KB raw, only in guided mode), released when the route is hidden.
  - Cup states derive from the steps (`lib/cup.ts`).
  - Spring and easing use frame time; sway, bob and spring are off under reduced motion.
  - Lights ×π for physical units; `PCFShadowMap`, since PCFSoft was removed in r186.
  - **Departures from the handoff:** camera raised to ~38° (it was ~20°, which hid the coffee under half full and the chocolate entirely), and the chocolate moved toward the far wall.
- **Editor:** add step / extra / note, edit inline, remove, and reorder by drag or keyboard (dnd-kit, French announcements); the steppers drive the skeleton rows and the ratio.
- **Label:** feeds out of the printer slot in jerks (1.1 s); fades under reduced motion.
- **Transitions (§4b):**
  - Title morph dial ⇄ sheet ⇄ ticket; play pill ⇄ ink slot; scan button ⇄ viewfinder; empty shelf slot ⇄ cartel viewfinder.
  - The dial sinks and rises; the nav pill stays put; directional slides; iOS swipe-back guard; reduced-motion cross-fade.
  - Morph links prefetch, and params pages use `<Suspense>` so navigations stay instant.
- **Tests:**
  - Unit: cup, dial, staff.
  - E2E: dial, drag, scroll and snap, editor, label, reduced motion, title morph.
  - A WebKit project (iPhone 13) runs in CI.

Not done / open:
- Stretch transitions (label → dial marker, cartel → shelf); pencil → title morph (forward slide only).
- Browser back/forward keeps the instant swap: Next restores the hidden route, no transition.
- WebKit not run locally: system libraries missing (`sudo npx playwright install-deps webkit`).
- Real iOS Safari / Android Chrome not tried.
- ~~**Short screens (P5):** at Safari's real iPhone 13 viewport the dial zone overlaps « Lire la partition ».~~ Fixed 2026-11-29, see P5.

Original scope:
- Dial: rotate on select (600 ms, `cubic-bezier(.2,.8,.2,1)`), markers, ← →, keyboard arrows, MOUTURE readout.
- Guided brew: scroll-snap, light mirror copy in the slot (translateY −scrollTop, aria-hidden), 140 ms JS snap fallback, step index, « Terminer ».
- 3D cup: port to TS module, current three lighting units recalibrated, frame-time spring/ease, sway/bob off under `prefers-reduced-motion`, dispose on unmount, `role="img"` label per state, steam SVG.
- Editor: steppers (44 px), live ratio, insertion rows (+ ÉTAPE / + EXTRA / + note), drag reorder.
- Label slide-out-of-slot animation (to design: proposal = translateY from −100 % under the slot bar, 700 ms, paper feed easing, reduced-motion → fade).
- Screen transitions from §4b (core links first: Cadran ↔ Partition ↔ Jouer, scanner, nav pill; stretch goals last).
- **Done when:** each interaction and transition works on iOS Safari + Android Chrome, no double animation on iOS swipe-back, reduced motion respected.

### P3 — Backend + auth ✅ (2026-11-29, local Supabase)
Done:
- **Database:** local Supabase in Docker (`npm run db:start`). One migration (`supabase/migrations/…_init.sql`) with RLS on all 6 tables (13 policies), plus triggers:
  - Recipes are numbered per coffee and signed from the author's profile, never from the client; signature and number are frozen afterwards.
  - Publishing (`publish_recipe`) writes a recipe and its steps in one transaction.
  - The active grinder must be one of yours.
- **Auth:** e-mail link + 6-digit code (French template with both), `/welcome` asks the first name once, sign-out from Le comptoir. `src/proxy.ts` refreshes the session and gates every page. A dormant SSO button turns on with `SUPABASE_SSO_PROVIDER` (Supabase custom OIDC).
- **Data:** `src/data/repo.ts` reads Supabase through `use cache: private` functions (per-session prefetch, so transitions stay instant), with tags refreshed by Server Actions.
- **Seed:** `npm run db:seed` loads the mockup's data for two demo users, Antonin and Camille, with deterministic ids shared with the tests.
- **Le cadran:** the active grinder's scale; an empty state for new accounts. Recipe bylines skip missing equipment.
- **Écrire:** publishes for real; the new recipe appears in « Autres partitions » for everyone.
- **Tests** (56 e2e on the production build, run twice):
  - Sign-in through Mailpit, first name, sign-out.
  - Sharing (the « done when »): Camille reads Antonin's published recipes but not his equipment or collection, in the UI and directly against the API; she can't correct his coffees or forge a signature; signed-out visitors read nothing.
  - Publishing as Camille, seen by Antonin.
- **CI:** starts Supabase, writes `.env.local` (`npm run db:env`), and fails if the generated types drift from the migrations.

Found along the way:
- In development, Next serves a `use cache: private` result once more after a change. `requireProfile` re-reads a missing first name; after saving the name, the page does a full load, because the browser router keeps « / » as the old redirect.
- Supabase's `Date.now()` outside a cache scope broke prefetch prerenders: fixed with `io()`.

Open:
- **Pangolin SSO** (decision 5): use the identity provider behind Pangolin via OIDC, or trust Pangolin's forwarded headers. Undecided; magic link works meanwhile.
- After other mutations (P4: add coffee, equipment), check that tagged private caches refresh in the browser.
- A cloud Supabase project is created at deploy (P6).

Original scope:
- Supabase project, migrations for §2, RLS policies, generated types.
- SSO sign-in, profile bootstrap (first name from SSO).
- Replace fixtures with server queries; recipe create/edit/publish (« SIGNÉE <PRÉNOM> »); « Autres partitions » = other users' recipes for the same coffee.
- **Done when:** two test accounts see each other's published recipes but not each other's equipment.

### P4 — Capture flows ✅ (2026-11-29, with fake externals; real Claude call needs a key)
Done:
- **L'étiquette** has three modes:
  - **CODE:** the back camera scans EAN/UPC codes (BarcodeDetector, or zxing-wasm served from `/zxing`, never from a CDN). « SAISIR LE CODE » types it, also the fallback when the camera is off.
  - The picture is a canvas the hidden `<video>` is drawn into, cropped to fill (2026-12-04): iOS Safari draws a camera `<video>` letterboxed for its first frames whatever its `object-fit`, a narrow upright strip before the full frame.
  - **PHOTO:** Claude reads the bag.
  - **MANUEL:** a form with a live label preview.
  - Lookup order for a barcode: our shared coffee base, then Open Food Facts (only the barcode is sent, generic user agent), normalised by Claude; without it, the plain fields open the form and are never kept as the registry's coffee (2026-12-15).
  - Incomplete readings open the manual form prefilled. The label prints from the slot when a coffee is found.
- **Adding a coffee** is one transaction (`add_coffee`, migration `…_capture.sql`). It reuses a known barcode, never adds a coffee twice, and gives it a recipe so it shows on the dial: the first published one, or a private starter (mid-scale grind, 18 → 36 g, 28 s). The dial opens on the new coffee.
- **Le cartel:** photo → Claude → museum card → « Poser sur mon comptoir » (next shelf slot; a first grinder becomes the active one). « Corriger à la main » edits type, brand, model and graduation; « Pas de photo ? » starts from the form.
- **Claude** (`src/lib/capture/vision.ts`):
  - `claude-haiku-5-5` for both calls (env-overridable), structured outputs with Zod, effort low (bag) or medium (appliance).
  - Refusals, truncation, a missing key or rate limits all end in a French message and the manual form.
  - Photos are downscaled in the browser to 1568 px before upload.
- **Le comptoir:** the shelf is one row that shrinks, then scrolls sideways.
- **Tests:**
  - `CAPTURE_FAKE=1` (honoured only with a local Supabase) swaps the registry and Claude for fixed answers.
  - `e2e/capture.spec.ts` covers all three modes, de-duplication, the private starter recipe and both cartel paths. It runs as « Lou », a brand-new account per browser project and run (`e2e/accounts.ts`), since the projects run side by side.
  - The capture screenshots compare the scanned or photographed end state.
  - The seed now also removes anything added to Antonin's and Camille's accounts, and deletes every `e2e-*` account with the coffees it added.
- **Found along the way:** a photo picked before hydration was lost (the input is now disabled until then); hidden headings tripped two test waits.

Open:
- No real Gemini call has run: set `GEMINI_KEY` (server-only) and try a real bag and grinder, ideally with the 20 + 10 photo check from §1b. On a phone the camera needs HTTPS (`next dev --experimental-https`, or deploy).
- ~~Markers on close grinds overlap on the dial~~: fixed 2026-12-01, one stop per coffee.
- Photos are not stored (`coffees.photo_path` unused). ~~No per-user rate limit on Claude calls~~: done in P5.

Original scope:
- CODE: camera → barcode → Open Food Facts → upsert shared `coffees` → label prints → « Ranger dans ma caféothèque ».
- PHOTO: client downscale → `api/read-bag` (Claude, structured output: region, country, roaster, roast, process, weight) → same label.
- MANUEL: form (to design).
- Le cartel: photo → `api/identify-equipment` (type, brand, model, usage, graduation → `grind_scale`) → « Poser sur mon comptoir »; « Corriger à la main » form.
- **Done when:** a real bag and a real grinder go end to end; failures fall back to manual.

### P5 — Hardening ✅ (2026-11-29, VoiceOver pass pending)
**Short screens ✅ (2026-11-29).** Checked at 375 × 548 (iPhone SE Safari), 360 × 640, 390 × 664 (iPhone 13 Safari), 390 × 844, 430 × 932; `e2e/layout.spec.ts` runs those 20 checks.
- **Fixed screens** (Le cadran, guided mode) are size containers with three height tiers (`@container screen`): ≥ 780 is the mockup, 620–779 medium, 540–619 short.
  - Le cadran: the info block tightens and the dial shows less of its arc. In the medium tier the dial zone fills what is left (296–340 px), so the selected marker always clears the nav pill.
  - Guided mode: cup / step height 281 / 261 → 220 / 240 → 168 / 222. The script measures the step, so snapping follows. On short screens the cup sits below the header.
  - Below 540 px the screen stops shrinking and scrolls.
- **Capture screens:** the viewfinder takes the leftover room (min 120 / 140 px), its drawing scales, and the main button stays above the fold.
- **Le comptoir:** the nav pill is now `position: fixed` with a paper fade behind it, the shelf columns scale with the width, and the shelf moves up on short phones.
- **Titles:** they shrink to fit long names (`lib/fit.ts`, 0.46 em per character): « Yirgacheffe » fits at 360 px.
- **Safe areas:** `--safe-top` / `--safe-bottom` for installed-app mode; the nav pill clears the home indicator.
- **Écrire:** stepper values never wrap at 360 px.
- The WebKit CI project can now use the real iPhone 13 viewport (390 × 664).

**The rest ✅ (2026-11-29):**
- **Error screens:** `not-found.tsx` (« Introuvable », also for a recipe that is gone or someone's draft), `error.tsx` (« Renversé », Réessayer), `global-error.tsx`. Same paper style (`components/MessageScreen`).
- **« Mes partitions »** (`/recipes`, from Le comptoir): every recipe you wrote, newest first, drafts tagged BROUILLON.
- **Claude calls:**
  - A ceiling of 20 per person per 24 hours (30 an hour until 2026-12-15), for the people in the table `capture_guests` only, across bag, appliance and registry calls (`take_capture_call`, migration `…_capture_limit.sql`). It lives in the database, so calling the function directly cannot get round it. Past it: a French message and the manual form. Registry lookups fall back to plain field mapping instead.
  - Everyone else keeps barcodes and the manual forms, and can ask for photo reading: an e-mail to `ACCESS_REQUESTS_TO` (2026-12-15; 3 a day per person, 20 in all; `app/access-actions.ts`), accepted with `npm run k8s:invite`.
  - Every action re-checks the session; images are capped at 5 MB and only JPEG / PNG / WebP data URLs are accepted.
  - The browser steps JPEG quality down (0.85 → 0.48) until a photo fits the 1 MB Server Action body limit.
  - An action that throws (offline, server down) and a photo the browser cannot decode now say so in French, instead of spinning forever (`lib/capture/settle.ts`; redirects still go through).
- **Installable:** `app/manifest.ts` (standalone, portrait, paper-coloured), SVG favicon, Apple touch icon, 192 / 512 / maskable PNGs. The proxy lets the manifest through signed out.
- **Headers** on every response (`next.config.ts`): nosniff, `X-Frame-Options: DENY` + `frame-ancestors 'none'`, strict referrer, `Permissions-Policy` (camera on this origin only), HSTS, no `X-Powered-By`. No script CSP: Next's inline scripts would need nonces, which would make every page dynamic.
- **a11y:** axe now runs on 17 screens and states, including the printed label, MANUEL, both cartel phases, both sign-in steps, bienvenue, Mes partitions and the 404. It waits for animations to end: mid-print, axe measured light text against the label sliding past.
- **Already in place:** three.js loads only in guided mode (dynamic import); the column stops at 430 px on desktop; empty states (« Vide » dial, CAMÉRA INDISPONIBLE, not in the registry, Claude unsure → form).
- **Found by the first CI run:** both browser projects shared one capture account, so the second found the first one's coffees (now one fresh account each). It also exposed a race: two people adding the same new barcode at once made the second insert fail on `barcode unique`; `add_coffee` now takes the other's row (`on conflict`).
- **Tests:** `e2e/hardening.spec.ts` covers the 404s, Mes partitions, the ceiling (31st call refused, log unreadable, then the app's message), the failure paths, headers and the manifest. `capture.spec.ts` checks the draft tag.

Open:
- VoiceOver pass on a real iPhone; real-device check of the camera over HTTPS.
- ~~Close grind markers overlap on the dial~~: one stop per coffee (2026-12-01).

### Language ✅ (2026-11-30)
- **No French in code:** routes, file names, identifiers, form fields, comments and tests are in English. French lives only in the message catalogue and in content (demo data, what people write).
- **Message catalogues:** every string a person reads or hears (labels, aria-labels, page titles, errors, units, plurals) is in `src/i18n/messages/fr.json` (the mockup's copy, unchanged) and `en.json`, read through `t` / `fill()` / `plural()` from `@/i18n`. A unit test keeps both catalogues on the same keys and placeholders.
- **Language:** `NEXT_PUBLIC_LOCALE` (`fr` by default, or `en`) at build time; `<html lang>`, number formats, the manifest and Claude's instructions follow it. Per-person choice is a later step.
- **Server Actions return error keys,** never text; the screen shows `t.errors[key]`.
- **Language-neutral data** (migration `…_language_neutral.sql`): roasts are `light / medium / dark`; the grind, shot and stop steps are stored by kind and worded from the recipe's numbers when shown, so a recipe written in French reads in English too. Steps people write keep their text.
- **Tests** read copy from the catalogue (`e2e/text.ts`); the demo content moved to `src/data/fixtures.json`, the fake capture answers to `src/lib/capture/fakes.json`.
- **Still French by nature:** the sign-in e-mail template (rendered by Supabase), the designer's mockup file names (`design/canvas`, `design/screens`), the project name in demo e-mail addresses, and comments in the already-merged first migration.

### Navigation rework ✅ (2026-11-30, user request)
- **No nav pill.** The avatar on the dial opens the profile (`/profile`, was `/counter`; the screen keeps the mockup's « LE COMPTOIR DE » heading) and a « ← CADRAN » link on its label line goes back.
- **Adding a coffee is a gesture:** « GLISSE VERS LE HAUT POUR AJOUTER » under the dial, and dragging the dial up lifts it to L'étiquette; dragging L'étiquette down drops it back (see the transitions table).
- **One page (2026-12-01):** the dial and L'étiquette are one route-level page, so lifting no longer waits for a page to render (120–160 ms before, measured on a production build) and moves the live screens. The camera only starts once adding is under way (it asks for permission then, never on the dial) and stops when L'étiquette is left. The hint is also a link, for a tap, the keyboard and screen readers. Sideways drags still turn the dial (one recogniser, axis-locked: `lib/lift.ts`).
- **One stop per coffee (2026-12-01):** the dial spaces coffees evenly in grind order instead of placing them at their setting; turning clicks from one to the next (notchy drag, a haptic tick per coffee, the info follows live) and settles with a small overshoot. Each coffee's setting was on the rim above it (since then: A to Z with index letters, see « Grind per coffee »).
- **Grind per coffee (2026-12-01, user request):** the dial is for remembering which grind goes with which coffee; recipes are extra content. The setting moved from the recipe to `user_coffees.grind` (migration `20261201100000_grind_per_coffee.sql` kept what the dial showed). Coffees go from A to Z (finding one by name), the rim prints index letters, and the readout is the answer, with − / + to change it (saved 0.7 s after the last tap, or when the dial is left). Adding a coffee no longer makes a hidden starter recipe: it lands mid-scale on the grinder. « Les partitions » opens `/coffee/[id]` (mine, others', « Écrire ma partition » → `/coffee/[id]/write`); a recipe's ✕ returns there. A sort switch on that line orders the dial by name or by roaster (`profiles.dial_order`, so it follows the user across devices).
- **Mechanical motion** tokens: `--ease-snap`, `--ease-fall`, `--overshoot`, `--bounce`, `--dur-spring` / `--ease-spring`; haptic ticks on latch, lift and landing (Android; iOS Safari has no vibration API).
- Screenshot budgets for Main and Profil carry the reason (`e2e/visual.spec.ts`); e2e covers the short drag (springs back) and the long one (latches, lands on `/add`).

### Ratings ✅ (2026-12-03, user request)
- **Rating:** 1 to 5 marks on someone else's published recipe, at the end of guided mode, above « Terminer la partition » (changed at will on each brew). Never on your own recipe (RLS).
- **Popularity** is how many people other than the author finished the recipe in guided mode (`recipe_brews`, one row per person).
- **A coffee's page** lists its recipes in one list with a sort switch: most recent, most brewed, best rated (an average pulled toward 3 while few have rated, so one 5 does not outrank twenty 4.6), or only mine (drafts included). Pure ordering in `lib/ratings.ts`; totals from `recipe_stats()` (migration `20261203160000_recipe_ratings.sql`).

### Recipe opens in guided mode ✅ (2026-12-03, user request)
- **No recipe sheet:** the sheet only repeated the coffee's name and a curve before « Jouer la partition ». A recipe, from a coffee's recipes or « Mes partitions », opens guided mode at `/recipe/[id]` (`/recipe/[id]/play` redirects there).
- **Guided mode's header** gains the pencil (→ `/recipe/[id]/edit`) next to the step count; ✕ and « Terminer » go back to the coffee's recipes, and so does publishing a recipe (the new one comes first).
- **Gone with the sheet:** the extraction curve, the « Autres partitions » tickets, and rating outside a brew.

### What I own ✅ (2026-12-04, user request)
- **Kept for me:** the editor offers « Publier pour tout le monde » and « Garder pour moi ». A recipe kept for me has no `published_at`: only I see it, tagged « PRIVÉE » among mine. Published, it stays published.
- **Mine, changed in place:** the pencil on my own recipe reads « Modifier ma partition » and opens it as written (« MA PARTITION »); saving replaces it (`publish_recipe(…, p_publish, p_recipe_id)`), so its ratings and brews stay. Someone else's recipe still opens a new one of mine, starting from its settings.
- **Deleting my recipe:** « Supprimer la partition » under the editor, asked first, then back to the coffee's recipes.
- **Removing a coffee from my dial:** « Retirer de mon cadran » at the bottom of its recipes page, asked first (`remove_coffee()`): it leaves my dial with the recipes I kept for me; my published ones stay for everyone. The coffee itself is shared and stays. Migration `20261204160000_keep_and_remove.sql` (the old app keeps working against it: the new parameters have defaults).
- **On iPhone:** the coffee's name sits on a line of fixed height, bottom-aligned, so the roaster and « Les partitions » no longer move with the name's length; under Safari 26's floating toolbar the page shows the body's colour, so the body is ink while the dial is the still screen (phone widths only).

### Journal and advice ✅ (2026-12-29, user request; checked on a local stand-in for Supabase)
- **Recipes stand alone:** a recipe is no longer tied to a coffee. They live at `/recipes` (from the profile), with the sort switch a coffee's page had (recent, popular, rated, mine) and one numbering for all. Older recipes without a title took their coffee's name. ✕, « Terminer », publishing and deleting go back there. `recipes.coffee_id` stays, nullable, so the old app keeps working during a rollout.
- **No grind in a recipe:** it depends on the coffee and the grinder, so the first step reads « Moudre 18 g », captioned « À TA MOUTURE »; the dial and the journal say which. The editor sets dose, yield and time only, and shows the machine without the grinder. The old columns stay for the old app, unused.
- **Le carnet** (`/coffee/[id]`): my rating for the coffee (1 to 5 stars, only mine), what to try next, then my cups, newest first. Removing a coffee from my dial deletes its rating and its cups; my recipes stay.
- **A cup** (`/coffee/[id]/taste`): only the verdict and the four settings are asked for; taste, flow, puck, how wet the puck is (4 answers), note and roast date are optional. The form starts from the last advice for dose and yield, and from the dial for the grind.
- **Le conseil** (`/tasting/[id]`): fixed rules in `lib/advice.ts`, no AI. One change at a time, the most telling first; « Mettre le cadran sur 12 » saves the grind. A tool is suggested only for a problem it fixes, seen more than once, and never one I own.
- **Petit matériel** (`/profile/kit`): WDT, self-levelling tamper, puck screen, basket. An answer left out is asked on the advice screen, at the moment it changes the advice (« Je ne sais pas » skips it).
- **Gear that changed:** after an advice about my gear (a WDT to buy, a dual-wall basket), the next cup asks whether it changed before going by the old answer, for up to two cups; the advice itself also has a button to say so.
- **Dose and portafilter:** the diameter comes from the machine's model (`lib/kit.ts`) or from me; a dose outside the basket's range is corrected before the grind.
- **No scale, no timer:** « Je ne sais pas » under SORTIE and TEMPS; it stays for the next cups. The rules that need them stay quiet, and a yield to change is said without figures. Doses are whole grams everywhere, advice included.
- Migrations `20261229120000_tastings.sql` and `20261229170000_cup_unknowns.sql`; apply them (`npm run k8s:db`) before rolling out the app.

### P6 — Deploy
- **Kubernetes (2026-12-01):** Supabase runs in the cluster too, with Helm: the supabase-community operator once, and one `supabase-project` release per app with its own Postgres (this app's: `cafeotheque`), e-mails sent through an SMTP server (`npm run k8s:smtp`, `npm run k8s:supabase`). Once main is green, GitHub builds the arm64 image and pushes it to GHCR; next to the cluster, `npm run k8s:follow` pulls each new build and rolls it out (`npm run k8s:deploy`, with an account limited to the app's namespace); `npm run k8s:db` applies the migrations (`deploy/README.md`). Supabase settings are read at run time (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, no longer `NEXT_PUBLIC_`), so one image runs against any Supabase.
- Later, if public: a Supabase project of its own, a domain, the same image.

---

## 6. Decisions needed

From the handoff:
1. ✅ **Recipe sheet vs guided mode** — decided 2026-11-29: the sheet keeps title, curve, MOUTURE/DOSE/SORTIE/TEMPS and a compact summary (« 5 ÉTAPES · 1 EXTRA » + the extras); full steps only in guided mode. One step list in the data. Superseded 2026-12-03: no sheet, a recipe opens in guided mode (« Recipe opens in guided mode »).
2. ✅ **Dial scale** — decided 2026-12-01: the dial no longer maps grind to angle. Coffees sit one stop apart (from A to Z since « Grind per coffee »), so coffees on the same setting never collide and any number fits. Grinders keep their `grind_scale` (Le cartel, the editor).
3. **Placeholders** — all from data (confirmed by handoff).

New, found while planning:
4. ✅ **Stack** — Next.js + Supabase.
5. ◐ **Sign-in** — e-mail magic link + code now; **Pangolin SSO** to come. Pangolin can't issue logins to apps; options: the IdP behind Pangolin through Supabase custom OIDC, or Pangolin's forwarded `Remote-Email` headers (app reachable only through Pangolin).
6. **Screens missing from the mockup** — sign-in, first-run (no grinder yet), empty dial, « Mes partitions » list, MANUEL form, manual equipment form, error states. Design them first or build plain versions in the same style?
7. ✅ **Several grinders** — one active grinder (`profiles.active_grinder_id`); recipes snapshot the grinder they were written for.
8. ✅ **Coffee N°** — per user, in the order added (`user_coffees.num`).
9. ✅ **Editing shared coffees** — only who added it (RLS).

## 7. Risks

- Open Food Facts likely misses many specialty bags → photo path is the main path; budget Gemini calls.
- Two-tone mirror text: must stay pixel-aligned with the scroller (fonts loaded before measuring; iOS momentum scroll).
- three lighting units changed since r149 → cup will look different until recalibrated; compare to canvas.
- Fixed 390 × 844 mockup vs real viewports: dial anchoring and 104 px display type need a responsive rule.
- View transitions snapshot only the viewport and freeze the three canvas as an image mid-transition; fine for short morphs, check the cup screen entry.
- Gemini may misread small or stylised bag print, or confuse close appliance models and invent a graduation → confidence threshold + manual confirm + editable graduation; eval before launch.
