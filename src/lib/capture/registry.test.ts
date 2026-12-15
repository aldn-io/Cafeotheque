import { beforeEach, describe, expect, it, vi } from "vitest";
import fakes from "./fakes.json";

/** The database and Gemini stand-ins: no coffee is known, and takeCaptureCall says who may call. */
const { rpc, takeCaptureCall, normaliseRegistryRecord } = vi.hoisted(() => ({
  rpc: vi.fn(),
  takeCaptureCall: vi.fn(),
  normaliseRegistryRecord: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("./limit", () => ({ takeCaptureCall }));
vi.mock("./vision", () => ({ normaliseRegistryRecord, fakeExternals: () => false }));
vi.mock("@/lib/supabase/server", () => {
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: null }) };
  return { createClient: async () => ({ from: () => query, rpc }) };
});

import { lookupBarcode } from "./registry";

const product = {
  product_name: "Ground coffee 250 g",
  origins: "Colombia",
  categories_tags: ["en:coffees"],
};

beforeEach(() => {
  vi.resetAllMocks();
  rpc.mockResolvedValue({ data: "coffee-id", error: null });
  vi.stubGlobal("fetch", async () => Response.json({ status: 1, product }));
});

describe("lookupBarcode", () => {
  it("keeps a complete answer read by Gemini as the registry's coffee", async () => {
    takeCaptureCall.mockResolvedValue(null);
    normaliseRegistryRecord.mockResolvedValue({ ok: true, value: fakes.registry });
    const r = await lookupBarcode(fakes.knownBarcode);
    expect(r).toMatchObject({
      ok: true,
      value: { complete: true, draft: { coffeeId: "coffee-id" } },
    });
    expect(rpc).toHaveBeenCalledWith("registry_coffee", expect.anything());
  });

  it.each([
    ["the user is not invited", "captureNotAllowed", undefined],
    ["Gemini does not answer", null, { ok: false, error: "geminiDown" }],
  ])(
    "opens the form on the plain record, kept for nobody, when %s",
    async (_, refused, reading) => {
      takeCaptureCall.mockResolvedValue(refused);
      normaliseRegistryRecord.mockResolvedValue(reading);
      const r = await lookupBarcode(fakes.knownBarcode);
      // Name and country are both there: still not complete.
      expect(r).toMatchObject({
        ok: true,
        value: {
          complete: false,
          draft: { coffeeId: null, region: "Ground coffee 250 g", country: "Colombia" },
        },
      });
      expect(rpc).not.toHaveBeenCalled();
    },
  );
});
