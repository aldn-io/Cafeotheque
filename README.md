# Ma caféothèque

Mobile-first web app for coffee, recipes and brewing gear. UI copy is in French.

- Design handoff: `Ma caféothèque — Design handoff.md`
- Build plan: `PLAN.md`
- Mockup sources: `design/canvas/` (see `design/README.md`)

## Stack

Next.js 16 (App Router) · React 19.3 · TypeScript strict · CSS Modules + tokens (`src/styles/tokens.css`) ·
Vitest · Playwright. Node 24 (`.nvmrc`).

## Local setup

Needs Node 24 and Docker.

```bash
npm install
npm run db:start     # local Supabase in Docker: Postgres, Auth, Mailpit (first run pulls images)
npm run db:env       # writes .env.local from it
npm run db:seed      # demo data
npm run dev          # http://localhost:3000
```

Local Supabase sends no real e-mail: sign-in links and codes land in its test inbox (Mailpit),
http://127.0.0.1:54324. Faster: `npm run login` prints a one-click sign-in link for the demo
account (`npm run login -- you@example.com` for any address).
Photo reading (bag, appliance) needs `GEMINI_KEY` in `.env.local`; without it the capture
screens fall back to the manual forms. `CAPTURE_FAKE=1` makes the barcode registry and Gemini answer
with fixed data, locally only (what the e2e tests use). Only the people in the table
`capture_guests` get photo reading, 20 Gemini calls a day each: `npm run db:seed` puts the demo
accounts there and clears their count. To add yourself locally: `docker exec
supabase_db_ma-cafeotheque psql -U postgres -c "insert into capture_guests values
('you@example.com')"`. Everyone else scans barcodes and types, and can press "ask for
AI access", which e-mails `ACCESS_REQUESTS_TO` (settings in `.env.example`).
On a phone: run `npm run dev`, then `npx cloudflared tunnel --url http://localhost:3000` and open
the `*.trycloudflare.com` address it prints (HTTPS, so the camera works). `next.config.ts` allows
those hosts in development; for another tunnel or proxy, add its host there. Sign in with the
six-digit code from the test inbox.
The demo accounts `antonin@cafeotheque.test` and `camille@cafeotheque.test` have the mockup's
coffees and recipes. Database admin: http://127.0.0.1:54323 (Supabase Studio, when started).

## Language

All UI text lives in `src/i18n/messages/<locale>.json` (`fr` is the mockup's copy, `en` the
English version); code never spells out copy. Build in English with `NEXT_PUBLIC_LOCALE=en`.
To add a language, copy `fr.json`, translate it and register it in `src/i18n/index.ts`
(`npm run test` checks that every catalogue has the same keys and placeholders).

## Commands

```bash
npm run dev          # http://localhost:3000, token specimen at /dev/tokens
npm run check        # lint + typecheck + format check + unit tests
npm run build
npm run e2e          # Playwright: seeds, signs in the demo users, 390 × 844 (E2E_PORT=3000 reuses a dev server)
npm run db:reset     # rebuild the local database from migrations + seed
npm run db:types     # regenerate src/lib/supabase/database.types.ts after a migration
VISUAL_REPORT=1 npm run e2e -- visual   # print each screen's real diff ratio
E2E_WEBKIT=1 npm run e2e                 # add the iPhone/WebKit project (needs: sudo npx playwright install-deps webkit)
node scripts/render-canvas.mjs           # re-render design/screens from design/canvas
npm run k8s:deploy -- <tag>   # roll the cluster out to an image CI built (deploy/README.md)
```

## Layout

```
src/app/            routes (App Router): /, /recipe/[id], …/play, …/edit, /add, /profile, /profile/add,
                    /recipes, /sign-in, /welcome · error + 404 screens · manifest + icons
src/styles/         tokens.css, type.css, transitions.css
src/components/     shared UI (buttons, tickets, curve, drawings, icons, transitions, cup/ = three.js cup)
src/data/           types, repo.ts (Supabase reads), fixtures (seed source, P4 stand-ins)
src/lib/supabase/   server client, generated types · src/lib/auth.ts: session helpers
src/proxy.ts        session refresh + sign-in gate
supabase/           config, migrations, e-mail template
scripts/            seed, env writer, canvas renderer
src/i18n/           message catalogues (fr, en) and t / fill / plural
src/lib/            pure logic: dial, curve, cup, staff, recipe, format, transitions (+ *.test.ts) · capture/: Gemini, registry, limits
e2e/                Playwright: foundations, a11y (axe), visual (vs design/screens), interactions, layout (5 phone sizes),
                    auth, sharing, capture, hardening
design/canvas/      mockup sources · design/screens/: their renders (scripts/render-canvas.mjs)
```

## License

The code is under the [PolyForm Noncommercial License 1.0.0](LICENSE): you can read, use and change it for any non-commercial purpose, but not for commercial use.

If you use it, please credit Antonin Laudon ([aldn.io](https://aldn.io)).

Everything that is not code is all rights reserved: the design handoff, `PLAN.md`, the mockups in `design/`, the texts and the icons.
