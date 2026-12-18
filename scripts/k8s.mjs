#!/usr/bin/env node
/**
 * The app and its Supabase in Kubernetes; see deploy/README.md.
 *   npm run k8s:smtp       the SMTP server Auth sends e-mails through (password on stdin)
 *   npm run k8s:supabase   the Supabase operator and this app's project (Helm)
 *   npm run k8s:db         apply supabase/migrations to that project's Postgres
 *   npm run k8s:env        the app's secret (web-env), from that project's keys
 *   npm run k8s:guests     who photos are read for
 *   npm run k8s:invite -- <e-mail>, k8s:uninvite -- <e-mail>   one more, one fewer
 *   npm run k8s:ghcr       the image pull secret, from a read:packages token on stdin
 *   npm run k8s:deployer -- <file> a kubeconfig for an account that may only roll the app out
 *   npm run k8s:deploy -- [tag]    deploy/k8s with that image tag, or the running one
 *   npm run k8s:follow     the newest build on GHCR, if not running: its commit, then deploy
 * They act on kubectl's current context (KUBE_CONTEXT to pick another).
 */
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newestBuild } from "./image-tags.mjs";

const IMAGE = "ghcr.io/aldn-io/cafeotheque";
const NAMESPACE = "cafeotheque";
/** This app's Supabase project (deploy/supabase/cafeotheque-values.yaml). */
const SUPABASE = { namespace: "supabase", name: "cafeotheque" };
/** supabase-community/supabase-kubernetes: the operator and the project at the same version. */
const CHARTS = {
  repo: "https://supabase-community.github.io/supabase-kubernetes",
  version: "0.8.6",
};
/** The app's public address: ${…} in deploy/supabase. */
const SETTINGS = { APP_URL: "http://localhost:8080" };
/** The account that rolls the app out (npm run k8s:deployer). */
const DEPLOYER = "deployer";

const CONTEXT = process.env.KUBE_CONTEXT;
const run = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, { stdio: ["pipe", "inherit", "inherit"], ...opts });
const read = (cmd, args) =>
  execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const kube = (args) => (CONTEXT ? ["--context", CONTEXT, ...args] : args);
const kubectl = (args, opts) => run("kubectl", kube(args), opts);
const kubectlRead = (args) => read("kubectl", kube(args));
const helm = (args) => run("helm", CONTEXT ? ["--kube-context", CONTEXT, ...args] : args);
const exists = (kind, name, namespace) => {
  try {
    kubectlRead(["get", kind, name, "-n", namespace]);
    return true;
  } catch {
    return false;
  }
};
const apply = (object) => kubectl(["apply", "-f", "-"], { input: JSON.stringify(object) });

/**
 * Writes a secret through stdin: its values never show in `ps` or land in a file. Replaced whole,
 * not applied: `kubectl apply` would keep a key that is no longer given.
 */
function applySecret(name, namespace, stringData, type = "Opaque") {
  const secret = {
    apiVersion: "v1",
    kind: "Secret",
    type,
    metadata: { name, namespace },
    stringData,
  };
  const verb = exists("secret", name, namespace) ? "replace" : "create";
  kubectl([verb, "-f", "-"], { input: JSON.stringify(secret) });
}

/** A key of a secret, decoded, for this script only: never printed. */
function secretValue(namespace, name, key) {
  const jsonpath = `jsonpath={.data.${key.replaceAll(".", "\\.")}}`;
  const b64 = kubectlRead(["get", "secret", name, "-n", namespace, "-o", jsonpath]);
  if (!b64) throw new Error(`No ${key} in secret ${namespace}/${name}`);
  return Buffer.from(b64, "base64").toString("utf8");
}

/**
 * The settings (ConfigMap cafeotheque/settings): APP_URL from the environment when given, else
 * as it was, else localhost (through kubectl port-forward).
 */
function settings() {
  kubectl(["apply", "-f", "deploy/k8s/namespace.yaml"]);
  const current = exists("configmap", "settings", NAMESPACE)
    ? JSON.parse(kubectlRead(["get", "configmap", "settings", "-n", NAMESPACE, "-o", "json"])).data
    : {};
  const data = Object.fromEntries(
    Object.entries(SETTINGS).map(([key, fallback]) => [
      key,
      process.env[key] || current?.[key] || fallback,
    ]),
  );
  apply({
    apiVersion: "v1",
    kind: "ConfigMap",
    metadata: { name: "settings", namespace: NAMESPACE },
    data,
  });
  return data;
}

/** The operator and this app's project, with ${…} in its values replaced by the settings. */
function supabase() {
  const vars = settings();
  const chart = (release, name, namespace, extra = []) =>
    helm([
      "upgrade",
      "--install",
      release,
      name,
      "--repo",
      CHARTS.repo,
      "--version",
      CHARTS.version,
      "-n",
      namespace,
      "--create-namespace",
      ...extra,
    ]);

  chart("supabase-operator", "supabase-operator", "supabase-operator");
  kubectl(
    ["wait", "-n", "supabase-operator", "deployment", "--all", "--for=condition=Available"].concat(
      "--timeout=5m",
    ),
  );
  kubectl(["apply", "-k", "deploy/supabase"]);

  const values = readFileSync("deploy/supabase/cafeotheque-values.yaml", "utf8").replace(
    /\$\{(\w+)\}/g,
    (_, key) => {
      if (!(key in vars)) throw new Error(`deploy/supabase uses \${${key}}, not a setting`);
      return vars[key];
    },
  );
  const dir = mkdtempSync(join(tmpdir(), "supabase-values-"));
  try {
    writeFileSync(join(dir, "values.yaml"), values);
    chart(SUPABASE.name, "supabase-project", SUPABASE.namespace, ["-f", join(dir, "values.yaml")]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  kubectl(
    ["wait", "-n", SUPABASE.namespace, `project/${SUPABASE.name}`, "--for=condition=Ready"].concat(
      "--timeout=10m",
    ),
  );
  console.log(`Supabase ready; the app's address: ${vars.APP_URL}`);
}

/** supabase/migrations into the project's Postgres, as `supabase db push` does elsewhere. */
async function db() {
  const { namespace, name } = SUPABASE;
  const password = secretValue(namespace, `${name}-postgres-auth`, "password");
  const port = "54400";
  const forward = spawn(
    "kubectl",
    kube(["port-forward", "-n", namespace, `svc/${name}-postgres`, `${port}:5432`]),
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  try {
    await new Promise((resolve, reject) => {
      forward.stdout.on("data", (d) => String(d).includes("Forwarding") && resolve());
      forward.on("exit", () => reject(new Error("port-forward stopped")));
    });
    const url = `postgresql://postgres:${encodeURIComponent(password)}@127.0.0.1:${port}/postgres?sslmode=disable`;
    run("npx", ["supabase", "db", "push", `--remote=${url}`, "--include-all", "--yes"]);
  } finally {
    forward.kill();
  }
}

/**
 * A secret's keys and values, decoded, for this script only: never printed. None: {}. Throws when
 * the cluster does not answer: taken for "none", that would wipe the settings it already has.
 */
function readSecret(name, namespace) {
  const found = kubectlRead([
    "get",
    "secret",
    name,
    "-n",
    namespace,
    "-o",
    "json",
    "--ignore-not-found",
  ]);
  const { data } = found.trim() ? JSON.parse(found) : {};
  return Object.fromEntries(
    Object.entries(data ?? {}).map(([k, v]) => [k, Buffer.from(v, "base64").toString("utf8")]),
  );
}

/**
 * The app's settings: this project's Supabase, inside the cluster, the mail server given to
 * k8s:smtp (for access requests), and OPTIONAL, which come from the environment when given
 * (empty: removed), else stay as the cluster has them.
 */
const OPTIONAL = ["GEMINI_KEY", "ACCESS_REQUESTS_TO"];
function env() {
  const { namespace, name } = SUPABASE;
  kubectl(["apply", "-f", "deploy/k8s/namespace.yaml"]);
  const current = readSecret("web-env", NAMESPACE);
  const mail = readSecret(`${name}-smtp`, namespace);
  const values = {
    SUPABASE_URL: `http://${name}-envoy.${namespace}.svc.cluster.local:8000`,
    SUPABASE_PUBLISHABLE_KEY: secretValue(namespace, `${name}-jwt`, "publishable-key"),
    ...Object.fromEntries(
      OPTIONAL.map((key) => [key, (process.env[key] ?? current[key] ?? "").trim()]),
    ),
    SMTP_HOST: mail.host,
    SMTP_PORT: mail.port,
    SMTP_USER: mail.user,
    SMTP_PASS: mail.pass,
    SMTP_SENDER: mail.sender,
  };
  const data = Object.fromEntries(Object.entries(values).filter(([, value]) => value));
  applySecret("web-env", NAMESPACE, data);
  console.log(
    [
      `web-env: ${data.SUPABASE_URL}`,
      data.GEMINI_KEY ? "with the Gemini key" : "no Gemini key (photos off)",
      data.ACCESS_REQUESTS_TO && data.SMTP_HOST ? "access requests on" : "access requests off",
    ].join(", "),
  );
}

/**
 * Who photos are read for (table capture_guests): an address, @example.com for a whole domain, or *
 * for anyone. Read by the app at each photo: no restart. Prints the list as it then is.
 */
function guests(change = "") {
  const who = process.argv[3] ?? "";
  if (change && !who) throw new Error("Give an address, @a-domain.com, or '*'");
  const { namespace, name } = SUPABASE;
  const psql = ["psql", "-U", "postgres", "-qAt", "-v", "ON_ERROR_STOP=1", "-v", `who=${who}`];
  kubectl(["exec", "-i", "-n", namespace, `${name}-postgres-0`, "-c", "postgres", "--", ...psql], {
    input: `${change}\nselect who from public.capture_guests order by who;\n`,
  });
}
const invite = () =>
  guests(
    "insert into public.capture_guests (who) values (lower(trim(:'who'))) on conflict do nothing;",
  );
const uninvite = () => guests("delete from public.capture_guests where who = lower(trim(:'who'));");

/**
 * The SMTP server Auth sends e-mails through (secret supabase/cafeotheque-smtp, read by
 * deploy/supabase/cafeotheque-values.yaml): SMTP_HOST, SMTP_PORT (default 587), SMTP_USER and
 * SMTP_SENDER (the From address) from the environment, the password on stdin.
 */
function smtp() {
  const pass = readFileSync(0, "utf8").trim();
  const {
    SMTP_HOST: host,
    SMTP_PORT: port = "587",
    SMTP_USER: user,
    SMTP_SENDER: sender,
  } = process.env;
  if (!host || !user || !sender || !pass) {
    throw new Error(
      "SMTP_HOST, SMTP_USER, SMTP_SENDER, and the password on stdin: … | npm run k8s:smtp",
    );
  }
  const { namespace, name } = SUPABASE;
  kubectl(["apply", "-f", "deploy/supabase/namespace.yaml"]);
  applySecret(`${name}-smtp`, namespace, { host, port, user, pass, sender });
  // Auth reads it when it starts.
  if (exists("deployment", `${name}-auth`, namespace)) {
    kubectl(["rollout", "restart", `deployment/${name}-auth`, "-n", namespace]);
  }
  console.log(`Secret ${namespace}/${name}-smtp: ${user} on ${host}:${port}, from ${sender}`);
}

/** The GitHub account a token belongs to: GHCR wants its name with the token. */
async function githubLogin(token) {
  const res = await fetch("https://api.github.com/user", {
    headers: { Authorization: `Bearer ${token}`, "User-Agent": "cafeotheque-k8s" },
  });
  if (!res.ok) throw new Error(`GitHub refused the token (HTTP ${res.status})`);
  return (await res.json()).login;
}

/**
 * The pull secret for the private image (deploy/k8s/deployment.yaml): a token of a GitHub
 * account that can read it, under that account's name.
 */
async function ghcr() {
  const token = readFileSync(0, "utf8").trim();
  if (!token) throw new Error("Pipe a GitHub token with read:packages only: … | npm run k8s:ghcr");
  const user = await githubLogin(token);
  const auth = Buffer.from(`${user}:${token}`).toString("base64");
  kubectl(["apply", "-f", "deploy/k8s/namespace.yaml"]);
  applySecret(
    "ghcr",
    NAMESPACE,
    {
      ".dockerconfigjson": JSON.stringify({
        auths: { "ghcr.io": { username: user, password: token, auth } },
      }),
    },
    "kubernetes.io/dockerconfigjson",
  );
  console.log(`Secret ${NAMESPACE}/ghcr`);
}

/**
 * The account that rolls the app out (k8s:follow): in the app's namespace only, it may update
 * the Deployment and the Service and follow the rollout; no secrets. Its kubeconfig goes to the
 * given file (readable by its owner only).
 */
function deployer() {
  const file = process.argv[3];
  if (!file) throw new Error("Give the kubeconfig's path: npm run k8s:deployer -- <file>");
  kubectl(["apply", "-f", "deploy/k8s/namespace.yaml"]);
  const metadata = { name: DEPLOYER, namespace: NAMESPACE };
  apply({ apiVersion: "v1", kind: "ServiceAccount", metadata });
  apply({
    apiVersion: "rbac.authorization.k8s.io/v1",
    kind: "Role",
    metadata,
    rules: [
      {
        apiGroups: ["apps"],
        resources: ["deployments"],
        verbs: ["get", "list", "watch", "create", "patch", "update"],
      },
      { apiGroups: ["apps"], resources: ["replicasets"], verbs: ["get", "list", "watch"] },
      {
        apiGroups: [""],
        resources: ["services"],
        verbs: ["get", "list", "create", "patch", "update"],
      },
      { apiGroups: [""], resources: ["pods"], verbs: ["get", "list", "watch"] },
    ],
  });
  apply({
    apiVersion: "rbac.authorization.k8s.io/v1",
    kind: "RoleBinding",
    metadata,
    roleRef: { apiGroup: "rbac.authorization.k8s.io", kind: "Role", name: DEPLOYER },
    subjects: [{ kind: "ServiceAccount", name: DEPLOYER, namespace: NAMESPACE }],
  });
  // A token that does not expire; deleting this secret revokes it.
  apply({
    apiVersion: "v1",
    kind: "Secret",
    type: "kubernetes.io/service-account-token",
    metadata: {
      name: `${DEPLOYER}-token`,
      namespace: NAMESPACE,
      annotations: { "kubernetes.io/service-account.name": DEPLOYER },
    },
  });
  kubectl(
    ["wait", "-n", NAMESPACE, `secret/${DEPLOYER}-token`, "--for=jsonpath={.data.token}"].concat(
      "--timeout=30s",
    ),
  );
  const token = secretValue(NAMESPACE, `${DEPLOYER}-token`, "token");

  // The cluster's address and CA, from the current context (only those leave this function).
  const { clusters } = JSON.parse(
    kubectlRead(["config", "view", "--minify", "--raw", "-o", "json"]),
  );
  const { server, "certificate-authority-data": ca } = clusters[0].cluster;
  const kubeconfig = {
    apiVersion: "v1",
    kind: "Config",
    clusters: [{ name: "cluster", cluster: { server, "certificate-authority-data": ca } }],
    users: [{ name: DEPLOYER, user: { token } }],
    contexts: [
      { name: DEPLOYER, context: { cluster: "cluster", user: DEPLOYER, namespace: NAMESPACE } },
    ],
    "current-context": DEPLOYER,
  };
  writeFileSync(file, JSON.stringify(kubeconfig, null, 2), { mode: 0o600 });
  console.log(`${file}: ${NAMESPACE}/${DEPLOYER} on ${server}`);
}

/**
 * deploy/k8s with the image tag given (main-<run>-<sha>), or the running one, stamped with the
 * time of this rollout (the pod's cafeotheque/deployed-at, shown at /version); waits for the
 * rollout and, when the new version does not come up, puts the previous one back.
 */
function deploy() {
  let tag = process.argv[3];
  if (!tag) {
    const image = exists("deployment", "web", NAMESPACE)
      ? kubectlRead([
          "get",
          "deployment/web",
          "-n",
          NAMESPACE,
          "-o",
          "jsonpath={.spec.template.spec.containers[0].image}",
        ])
      : "";
    tag = image.split(":")[1];
    if (!tag) throw new Error("Give a tag: npm run k8s:deploy -- main-<run>-<sha>");
  }
  if (!/^[\w][\w.-]{0,127}$/.test(tag)) throw new Error(`Not an image tag: ${tag}`);

  const pattern = new RegExp(`^(\\s*image: )${IMAGE.replaceAll(".", "\\.")}(:\\S+)?$`, "m");
  const stamp = /^(\s*cafeotheque\/deployed-at: ).*$/m;
  const manifests = read("kubectl", ["kustomize", "deploy/k8s"]);
  if (!pattern.test(manifests)) throw new Error(`No ${IMAGE} in deploy/k8s`);
  if (!stamp.test(manifests)) throw new Error("No cafeotheque/deployed-at in deploy/k8s");
  const input = manifests
    .replace(pattern, `$1${IMAGE}:${tag}`)
    .replace(stamp, `$1"${new Date().toISOString()}"`);
  kubectl(["apply", "-f", "-"], { input });
  try {
    kubectl(["rollout", "status", "deployment/web", "-n", NAMESPACE, "--timeout=5m"]);
  } catch (error) {
    try {
      kubectl(["rollout", "undo", "deployment/web", "-n", NAMESPACE]);
    } catch {
      // The first rollout has nothing to go back to.
    }
    throw error;
  }
  console.log(`${IMAGE}:${tag} is running`);
}

/**
 * Next to the cluster, every minute (deploy/README.md): the newest build CI pushed to GHCR, if it
 * is not the one running, is checked out in this working copy (a clone of the repository: its
 * manifests and this script as they were for that build) and rolled out by `deploy`. Reads GHCR
 * with a read:packages token (the file GHCR_TOKEN_FILE); silent when there is nothing to do.
 */
async function follow() {
  const file = process.env.GHCR_TOKEN_FILE;
  const token = file ? readFileSync(file, "utf8").trim() : "";
  if (!token) throw new Error("GHCR_TOKEN_FILE: a file with a read:packages token");
  const name = IMAGE.replace(/^ghcr\.io\//, "");

  const basic = Buffer.from(`${await githubLogin(token)}:${token}`).toString("base64");
  const auth = await fetch(`https://ghcr.io/token?service=ghcr.io&scope=repository:${name}:pull`, {
    headers: { Authorization: `Basic ${basic}` },
  });
  if (!auth.ok) throw new Error(`GHCR refused the token (HTTP ${auth.status})`);
  const { token: pull } = await auth.json();
  const res = await fetch(`https://ghcr.io/v2/${name}/tags/list?n=1000`, {
    headers: { Authorization: `Bearer ${pull}` },
  });
  if (res.status === 404) return; // no build pushed yet
  if (!res.ok) throw new Error(`GHCR tags of ${IMAGE}: HTTP ${res.status}`);
  const newest = newestBuild((await res.json()).tags ?? []);
  if (!newest) return;

  const running = exists("deployment", "web", NAMESPACE)
    ? kubectlRead([
        "get",
        "deployment/web",
        "-n",
        NAMESPACE,
        "-o",
        "jsonpath={.spec.template.spec.containers[0].image}",
      ])
    : "";
  if (running === `${IMAGE}:${newest.tag}`) return;

  console.log(`${new Date().toISOString()} ${running || "nothing"} → ${newest.tag}`);
  run("git", ["fetch", "--quiet", "origin", "main"]);
  run("git", ["checkout", "--quiet", "--detach", newest.sha]);
  run(process.execPath, ["scripts/k8s.mjs", "deploy", newest.tag]);
}

const commands = {
  smtp,
  supabase,
  db,
  env,
  guests: () => guests(),
  invite,
  uninvite,
  ghcr,
  deployer,
  deploy,
  follow,
};
const command = commands[process.argv[2]];
if (!command) {
  console.error(`Usage: node scripts/k8s.mjs ${Object.keys(commands).join("|")}`);
  process.exit(1);
}
await command();
