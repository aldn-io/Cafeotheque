import { describe, expect, it } from "vitest";
import { isAllowed } from "./allowed";

describe("isAllowed", () => {
  it("lets the listed addresses through, whatever the case and spaces", () => {
    const list = "lou@example.com, Max@Example.com";
    expect(isAllowed("lou@example.com", list)).toBe(true);
    expect(isAllowed("MAX@example.com", list)).toBe(true);
    expect(isAllowed("ou@example.com", list)).toBe(false);
    expect(isAllowed("lou@example.com.evil.test", list)).toBe(false);
  });

  it("lets anyone through with *, and nobody when the list is empty", () => {
    expect(isAllowed("anyone@example.com", "*")).toBe(true);
    expect(isAllowed("anyone@example.com", undefined)).toBe(false);
    expect(isAllowed("anyone@example.com", "")).toBe(false);
    expect(isAllowed("", "lou@example.com,")).toBe(false);
    expect(isAllowed(undefined, ",")).toBe(false);
  });

  it("lets a whole domain through, and only that one", () => {
    expect(isAllowed("Lou@Example.com", "@example.com")).toBe(true);
    expect(isAllowed("lou@sub.example.com", "@example.com")).toBe(false);
    expect(isAllowed("lou@notexample.com", "@example.com")).toBe(false);
    expect(isAllowed("@example.com", "@example.com")).toBe(false);
  });
});
