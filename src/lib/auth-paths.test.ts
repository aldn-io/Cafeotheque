import { describe, expect, it } from "vitest";
import { localRedirect, safeNext } from "./auth-paths";

describe("safeNext", () => {
  it("keeps in-app paths", () => {
    expect(safeNext("/recipe/abc")).toBe("/recipe/abc");
    expect(safeNext("/profile?x=1")).toBe("/profile?x=1");
  });

  it("refuses anything that could leave the site", () => {
    expect(safeNext("https://evil.example")).toBe("/");
    expect(safeNext("//evil.example")).toBe("/");
    expect(safeNext("/\\evil.example")).toBe("/");
    expect(safeNext(null)).toBe("/");
  });

  it("refuses what a browser turns into another site", () => {
    // Browsers drop tabs and newlines from a URL: "/\t/evil.example" becomes "//evil.example".
    expect(safeNext("/\t/evil.example")).toBe("/");
    expect(safeNext("/\n/evil.example")).toBe("/");
    expect(safeNext("/\r\n/evil.example")).toBe("/");
    expect(safeNext("/\t\\evil.example")).toBe("/");
    expect(safeNext("/.//evil.example")).toBe("/");
    expect(safeNext("/a/..//evil.example")).toBe("/");
    expect(safeNext("javascript:alert(1)")).toBe("/");
  });

  it("gives back a clean path, without the characters a browser would drop", () => {
    expect(safeNext("/recipe/\tabc")).toBe("/recipe/abc");
    expect(safeNext("/profile#shelf")).toBe("/profile#shelf");
  });
});

describe("localRedirect", () => {
  it("points at a path, never at the host the server thinks it has", () => {
    const res = localRedirect("/sign-in?error=link");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("/sign-in?error=link");
    expect(localRedirect("https://evil.example").headers.get("location")).toBe("/");
  });
});
