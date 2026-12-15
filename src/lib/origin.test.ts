import { describe, expect, it } from "vitest";
import { origin } from "./origin";

describe("origin", () => {
  it("says the region and the country", () => {
    expect(origin({ name: "Yuppie", region: "Tolima", country: "Colombie" })).toEqual([
      "Tolima",
      "Colombie",
    ]);
  });

  it("leaves out what the name already says, and what is not known", () => {
    expect(origin({ name: "Guji", region: "guji", country: "Éthiopie" })).toEqual(["Éthiopie"]);
    expect(origin({ name: "Blend", region: "", country: "" })).toEqual([]);
  });
});
