import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Every file under a folder, recursively. */
function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)],
  );
}

describe("deploy", () => {
  it("sends the same sign-in e-mail locally and from Kubernetes", () => {
    const local = readFileSync("supabase/templates/magic_link.html", "utf8");
    const cluster = readFileSync("deploy/supabase/email/magic_link.html", "utf8");
    expect(cluster).toBe(local);
  });

  it("only substitutes the cluster's settings into deploy/supabase", () => {
    // npm run k8s:supabase replaces every ${…} there, from scripts/k8s.mjs's SETTINGS.
    const script = readFileSync("scripts/k8s.mjs", "utf8");
    const settings = /const SETTINGS = \{([^}]*)\}/.exec(script)?.[1] ?? "";
    const keys = [...settings.matchAll(/(\w+): "/g)].map((m) => m[1]);
    expect(keys).toContain("APP_URL");
    for (const file of files("deploy/supabase")) {
      for (const [match, key] of readFileSync(file, "utf8").matchAll(/\$\{?(\w*)/g)) {
        expect(keys, `${file}: ${match}`).toContain(key);
      }
    }
  });
});

describe("image tags", () => {
  it("follows the newest CI build, by run number, and ignores other tags", async () => {
    const { newestBuild } = await import("../../scripts/image-tags.mjs");
    expect(newestBuild([])).toBeNull();
    expect(newestBuild(["latest", "local", "main-x-abc1234"])).toBeNull();
    expect(newestBuild(["main-9-aaaaaaa", "main-12-bbbbbbb", "main-10-ccccccc", "latest"])).toEqual(
      { tag: "main-12-bbbbbbb", run: 12, sha: "bbbbbbb" },
    );
  });
});

describe("invitations", () => {
  it("add one address to the list, once, and refuse anything else", async () => {
    const { addGuest } = await import("../../scripts/guests.mjs");
    expect(addGuest(undefined, "lou@example.com")).toBe("lou@example.com");
    expect(addGuest("lou@example.com, Max@example.com", " Eve@example.com ")).toBe(
      "lou@example.com,max@example.com,eve@example.com",
    );
    expect(addGuest("lou@example.com", "LOU@example.com")).toBe("lou@example.com");
    for (const bad of [undefined, "", "eve", "*", "a@b.co,c@d.co"]) {
      expect(() => addGuest("lou@example.com", bad)).toThrow("address");
    }
  });
});

describe("deployment date", () => {
  it("is stamped by k8s:deploy where the manifest says, and reaches the app", () => {
    const manifest = readFileSync("deploy/k8s/deployment.yaml", "utf8");
    const script = readFileSync("scripts/k8s.mjs", "utf8");
    expect(manifest).toMatch(/^\s+cafeotheque\/deployed-at: "unknown"$/m);
    expect(manifest).toContain("fieldPath: metadata.annotations['cafeotheque/deployed-at']");
    expect(manifest).toContain("name: APP_DEPLOYED_AT");
    expect(script).toContain("cafeotheque\\/deployed-at");
  });
});
