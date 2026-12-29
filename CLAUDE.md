@AGENTS.md

# Ma caféothèque

- Plan and phase status: `PLAN.md`. Design source of truth: `Ma caféothèque — Design handoff.md` + `design/canvas/`.
- Never hardcode UI text (labels, aria-labels, titles, placeholders, errors, units, plurals): it lives in `src/i18n/messages/fr.json` (the mockup's copy, exact) and every other catalogue (`en.json`), read via `t` / `fill()` / `plural()` from `@/i18n`. Add a key to every catalogue at once (`i18n.test.ts` checks).
- No French in code: routes, files, identifiers, form fields, comments and test names are English. Server Actions return `ErrorKey`s, never text. Stored data is language-neutral (enum ids, step kinds; see `lib/steps.ts`); content people write stays as written.
- Tests take copy from `e2e/text.ts` (the same catalogue) and content from `src/data/fixtures.json` / `src/lib/capture/fakes.json`.
- Colours, sizes, radii, motion: use the variables in `src/styles/tokens.css`, never raw hex in components.
- Accent (`--accent`) is a background, never small text on paper.
- Icons: `src/components/icons.tsx` (2 px line icons, `currentColor`, aria-hidden). Never emoji.
- Screen transitions: `<Shared name>` / `PageSlide` (`src/components/Transitions.tsx`) + `<Link transitionTypes={FORWARD|BACK}>`; names in `src/lib/transitions.ts`, CSS in `src/styles/transitions.css`. Links that morph into a `[id]` page need `prefetch`.
- The dial and the add-coffee screen are one page (`src/app/Home.tsx`, `/` and `/add`): moving between them is a live animation (`src/lib/lift.ts`), not a navigation. The camera mounts only while that view is active.
- CSS Modules hash `view-transition-name` and `@keyframes` names: set view-transition names inline (`style={{ viewTransitionName }}`) and match keyframes by suffix in tests.
- Pages that read `params` wrap that part in `<Suspense>` (Next 16 instant-navigation rule).
- Next 16 keeps visited routes mounted but hidden (Activity): effects must clean up (see `components/cup/Cup.tsx`).
- Layout must hold from 375 × 548 to 430 × 932 (`e2e/layout.spec.ts`). Fixed screens use height tiers with `@container screen (max-height: 779px | 619px)`; big display titles use `fitVar()` from `src/lib/fit.ts`.
- Data: read through `src/data/repo.ts` functions marked `"use cache: private"` with `cacheTag(TAGS.*)`; pages read them inside `<Suspense>`. Writes are Server Actions that re-check the session and call `invalidate(TAGS.*)` (`lib/auth.ts`: `updateTag`, plus a `next dev` cache workaround in `lib/dev-revision.ts`). Never trust client-sent identity: RLS and triggers enforce it.
- Deploy: `Dockerfile` (standalone server) + `deploy/` (Kubernetes: Supabase with Helm, the app; once main is green, GitHub builds the arm64 image and pushes it to GHCR; next to the cluster, `npm run k8s:follow` pulls new builds and rolls them out with `npm run k8s:deploy`; `deploy/README.md`). Schema changes also reach the cluster's Postgres with `npm run k8s:db`; a change to `supabase/templates/magic_link.html` is copied to `deploy/supabase/email/` (a unit test checks). Supabase settings are server-only, read at run time: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (never `NEXT_PUBLIC_`).
- Schema changes: add a migration in `supabase/migrations/`, then `npm run db:types` (CI fails on drift). Keep RLS on every table.
- Supabase calls outside a cache scope that can run during prerender need `await io()` first (token checks use `Date.now()`).
- Capture (`src/lib/capture/`): Gemini calls go through `vision.ts` only (the request itself is `gemini.ts`) (structured outputs, every failure → French message + manual fallback). External services must keep a `CAPTURE_FAKE` path so e2e never calls them.
- A barcode only ever stands for the registry's answer: a complete Open Food Facts reading, put in order by Gemini, is kept as a `registry` coffee at scan time (`registry_coffee`, nobody edits it) and added by its id; coffees read from a photo, typed, or corrected after a scan are the user's own, without a barcode (constraint `coffees_barcode_from_registry`).
- A coffee goes by its `name` ("Yuppie"); `region` and `country` are where it comes from, `""` when not known. Show them with `OriginLine` / `origin()` (`lib/origin.ts`), never as the title.
- A coffee's page is my journal (`/coffee/[id]`: stars, cups, advice); recipes are not tied to a coffee and live at `/recipes`. Never add a coffee or a grind to a recipe: the grind depends on the coffee and the grinder, so only `user_coffees` and `tastings` have one (`recipes.coffee_id`, `grind`, `grinder`, `grinder_scale` are only there for older builds).
- Advice on a cup comes from the rules in `src/lib/advice.ts` (pure, unit-tested), never from an AI call: one change at a time, no tool the person already owns. Rules return ids and numbers; the words are in `t.advice` (`lib/journal.ts`). In `kits`, null means "never answered": ask, never read it as "no".
- Pre-ground coffee: a null `grind` (`user_coffees`, `tastings`) means bought ground, nothing to set; show `t.common.preGround` where the value would be.
- A cup may not know its yield or time (`tastings.yield_g`, `time_s` null: no scale, no timer): never fill in a default for it. Doses are whole grams, in the advice too.
- UI copy never names the AI provider or explains what it does: at most « avec l’IA » / "with AI".
- Every Gemini call is preceded by `takeCaptureCall(kind)` (null, or the error to show: not in the table `capture_guests`, or past 20 calls in 24 hours; both checked in Postgres). What a screen shows follows `photoAccess()` (`lib/capture/access.ts`): the photo button, "ask for AI access", or neither. Client code awaits capture Server Actions through `settle()` so a thrown action shows a message instead of hanging.
- Run `npm run check` before finishing; `npm run e2e` for UI changes (needs `npm run db:start` + `npm run db:env`).
