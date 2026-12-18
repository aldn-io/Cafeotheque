# Kubernetes

The app and its Supabase run in a Kubernetes cluster:

| Namespace           | What                                                                                                                  | Open                                                                                                   |
| ------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `cafeotheque`       | the app (`deploy/k8s`): service `web`, port 8080                                                                      | `kubectl port-forward -n cafeotheque svc/web 8080`, then http://localhost:8080                         |
| `supabase-operator` | the Supabase operator, shared by every app (Helm chart `supabase-operator`)                                           | —                                                                                                      |
| `supabase`          | one Supabase project per app, each with its own Postgres; this app's is `cafeotheque` (Helm chart `supabase-project`) | the database: `kubectl port-forward -n supabase svc/cafeotheque-postgres 5432`, then `psql`            |

The services only answer inside the cluster. To open the app from elsewhere, point a proxy or a
tunnel at `web.cafeotheque.svc.cluster.local:8080`, then give the app that address (below).
Sign-in e-mails leave through an SMTP server (below). Local development and e2e keep using
the Supabase CLI stack (`npm run db:start`); the cluster's Supabase is separate, with its own data.

```
push to main ─► GitHub: check ─► green ─► image (arm64) ─► ghcr.io/aldn-io/cafeotheque:main-<run>-<sha>
                                                                  │
next to the cluster, every minute: npm run k8s:follow ◄───────────┘
   a newer tag than the running one? its commit (git), then npm run k8s:deploy ─► rollout
```

- GitHub never reaches the cluster: the cluster's side pulls. No self-hosted runner, no
  credentials for the cluster in GitHub.
- The old version keeps serving until the new one answers. If the new one is not ready within
  5 minutes, `k8s:deploy` puts the old one back (and `k8s:follow` tries again a minute later).
- Supabase and the migrations are not part of the push: `npm run k8s:supabase` when its charts
  or values change, `npm run k8s:db` before pushing an app that needs a new migration.

## Requirements

- `kubectl`, [Helm](https://helm.sh) 3 or 4, Node 24, and a kubeconfig that may create
  namespaces and install the operator (the set-up below).
- Next to the cluster (a machine that reaches its API): `kubectl`, Node 24 and `git`, for
  `npm run k8s:follow`. CI builds the image for arm64: the cluster's nodes are arm64.

## Set up (once)

```bash
npm ci
… | npm run k8s:smtp                     # the SMTP server for sign-in e-mails (below)
APP_URL=https://… npm run k8s:supabase   # the operator and this app's project (waits until ready)
npm run k8s:db                           # the app's tables
npm run k8s:env                          # the app's secret
npm run k8s:ghcr < token                 # the image pull secret (below)
npm run k8s:deployer -- ~/.kube/cafeotheque-deployer   # the follower's kubeconfig (below)
```

The commands act on kubectl's current context (`KUBE_CONTEXT` to pick another).

### E-mails

Auth sends the sign-in e-mails through an SMTP server: its settings in the environment, its
password on stdin (secret `supabase/cafeotheque-smtp`, which Auth reads when it starts):

```bash
SMTP_HOST=… SMTP_PORT=587 SMTP_USER=… SMTP_SENDER=noreply@… npm run k8s:smtp < password
```

`SMTP_SENDER` is the From address: one the SMTP provider lets this account send from. Run it
again to change a setting (it restarts Auth).

### GHCR

The image is private. The cluster pulls it with a GitHub token (classic) that has
`read:packages` only: GitHub → Settings → Developer settings → Personal access tokens → Tokens
(classic). Pipe it to `npm run k8s:ghcr` (secret `cafeotheque/ghcr`). CI pushes with the job's
own token.

### Following main

On a machine that reaches the cluster's API:

1. A clone of the repository that can `git fetch` (a read-only deploy key is enough). Each
   rollout checks out the commit of the build it deploys, with its manifests and scripts.
2. A file with a `read:packages` token (the one above, or another), readable by its owner only.
3. Every minute, from the clone, with `KUBECONFIG=` the file `npm run k8s:deployer` wrote and
   `GHCR_TOKEN_FILE=` that file: `node scripts/k8s.mjs follow` (a cron job, a systemd timer,
   launchd's `StartInterval`…). It prints nothing when there is nothing to roll out.
4. Turn the image job on: `gh variable set DEPLOY --body true`.

The follower's account (`cafeotheque/deployer`) may only update the app's Deployment and Service
and follow the rollout: no secrets, no other namespace. Deleting the secret
`cafeotheque/deployer-token` revokes its kubeconfig.

The newest build always wins: to go back, push a revert (or stop the follower, then
`npm run k8s:deploy -- main-<run>-<sha>`).

### The app's address

`APP_URL` is the app's address as people open it: sign-in links lead there (default
`http://localhost:8080`, through the port-forward above). It lives in the ConfigMap
`cafeotheque/settings`. To change it: `APP_URL=https://… npm run k8s:supabase`.

Browsers only open the camera on HTTPS (or `localhost`): from a phone, `APP_URL` is an HTTPS
address.

## Supabase with Helm

`npm run k8s:supabase` installs the charts of
[supabase-community/supabase-kubernetes](https://github.com/supabase-community/supabase-kubernetes)
(0.8.6, operator and project at the same version) with the Helm CLI, and applies
`deploy/supabase`:

- `supabase-operator`: the operator and its CRDs, once for the cluster.
- `cafeotheque` (chart `supabase-project`, values `cafeotheque-values.yaml`, with `${APP_URL}`
  filled in): this app's project: Postgres, Auth, PostgREST, Envoy (Realtime, Storage, Edge
  Functions and the pooler are off: the app does not use them; so are Studio and postgres-meta,
  which answer without credentials). Auth sends the app's French
  e-mail (`email/magic_link.html`, served by `cafeotheque-email.yaml`, kept equal to
  `supabase/templates/magic_link.html` by a unit test) through the SMTP server.
- `network-policy.yaml`: in `supabase`, Supabase's pods only take connections from each
  other and from the operator, and an app reaches its project through Envoy only (this one from
  `cafeotheque`). Another app adds its namespace there.
- **Another app** gets its own project: another release of `supabase-project` with its own
  values and `fullnameOverride`, so its own Postgres, keys and Auth settings.

`helm list -A` shows the releases.

### Migrations

`npm run k8s:db` applies `supabase/migrations` to the project's Postgres (`supabase db push`
through a port-forward; it only applies the new ones).

## Secrets (not in the image)

| Secret                       | What                                                                                                                                                | Made by              |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `cafeotheque/web-env`        | `SUPABASE_URL` (the project's gateway inside the cluster), `SUPABASE_PUBLISHABLE_KEY` (from the project), `GEMINI_KEY` and `ACCESS_REQUESTS_TO` if set, a copy of the SMTP server's settings | `npm run k8s:env`    |
| `cafeotheque/ghcr`           | the token that pulls the image                                                                                                                      | `npm run k8s:ghcr`   |
| `cafeotheque/deployer-token` | the follower's account, in its kubeconfig                                                                                                            | `npm run k8s:runner` |
| `supabase/cafeotheque-smtp`  | the SMTP server's address, login, password and From address | `npm run k8s:smtp`   |
| `supabase/cafeotheque-*`     | the project's Postgres password, JWT secret and API keys                                                                                            | the operator         |

Photo reading needs `GEMINI_KEY`. `ACCESS_REQUESTS_TO` is the address that hears from the people who
ask for it: without it, or without an SMTP server, they see no button. Give either or both to
`npm run k8s:env` (`ACCESS_REQUESTS_TO=you@example.com npm run k8s:env`): one left out stays as it
was. Then `kubectl rollout restart deployment/web -n cafeotheque`. Run it again after a change to the
SMTP server: the app has its own copy.

### Who gets photo reading

The people in the table `capture_guests`: nobody until you add them. No restart: the next photo is
read, and the photo button shows once they reopen the app, within five minutes otherwise.

```bash
npm run k8s:guests                          # the list
npm run k8s:invite -- someone@example.com   # or @example.com for a domain, '*' for anyone
npm run k8s:uninvite -- someone@example.com
```

Replying to an access request writes to the person who sent it: they are not told otherwise.

## Which build runs

`curl https://<the app's address>/version` answers with the image and the commit of the build
that is running, and when it was rolled out, without signing in:
`{"image": "ghcr.io/aldn-io/cafeotheque:main-<run>-<sha>", "commit": "…", "deployedAt": "2026-…Z"}`.
CI gives the first two to the image when it builds it; `k8s:deploy` stamps the third on the pod
(`cafeotheque/deployed-at`, so each run of it rolls the pods). Unknown values are `null`.

## By hand

`npm run k8s:deploy -- main-<run>-<sha>` rolls out any image CI built (a rollback, say); without
a tag it applies `deploy/k8s` again with the running one.

## Remove

`helm uninstall -n supabase cafeotheque` (the project, with its Postgres and its data),
`helm uninstall -n supabase-operator supabase-operator`,
`kubectl delete namespace cafeotheque supabase supabase-operator`, the follower (its scheduled
job, clone and token file), and `gh variable delete DEPLOY`.
