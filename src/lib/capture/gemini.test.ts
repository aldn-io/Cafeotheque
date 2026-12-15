import { afterEach, describe, expect, it, vi } from "vitest";
import { askGemini, geminiSchema } from "./gemini";
import { ApplianceReading, BagReading } from "./schemas";
import fakes from "./fakes.json";

const QUESTION = {
  key: "test-key",
  model: "some-model",
  thinking: "low" as const,
  system: "Read the bag.",
  input: [
    { type: "image" as const, mime_type: "image/jpeg", data: "AAAA" },
    { type: "text" as const, text: "Read this coffee bag." },
  ],
};

const answered = (text: string, status = "completed") => ({
  status,
  steps: [{ type: "thought" }, { type: "model_output", content: [{ type: "text", text }] }],
});

function gemini(body: unknown, status = 200) {
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () =>
    Response.json(body, { status }),
  );
  vi.stubGlobal("fetch", fetch);
  vi.spyOn(console, "error").mockImplementation(() => {});
  return fetch;
}

const error = async (body: unknown, status?: number) => {
  gemini(body, status);
  const r = await askGemini(BagReading, QUESTION);
  return r.ok ? null : r.error;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("askGemini", () => {
  it("sends the photo and the schema, keeps nothing at Google, and reads the answer", async () => {
    const fetch = gemini(answered(JSON.stringify(fakes.bag)));
    expect(await askGemini(BagReading, QUESTION)).toEqual({ ok: true, value: fakes.bag });

    const [url, init] = fetch.mock.calls[0];
    expect(url).not.toContain("test-key");
    expect(init.headers).toMatchObject({ "x-goog-api-key": "test-key" });
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({
      model: "some-model",
      store: false,
      system_instruction: "Read the bag.",
      input: QUESTION.input,
      response_format: { type: "text", mime_type: "application/json" },
    });
  });

  it("says what went wrong", async () => {
    const api = (code: string, message = "") => ({ error: { code, message } });
    expect(await error(api("authentication"), 401)).toBe("geminiKeyRefused");
    expect(await error(api("invalid_request", "API key not valid."), 400)).toBe("geminiKeyRefused");
    expect(await error(api("quota_exceeded"), 429)).toBe("geminiBusy");
    expect(await error(api("service_unavailable"), 503)).toBe("geminiDown");
    expect(await error(api("invalid_request", "Unable to process input image"), 400)).toBe(
      "geminiPhotoUnreadable",
    );
    expect(await error(api("safety"), 400)).toBe("geminiRefused");
    expect(await error({ status: "failed", errors: [{ code: "image_safety" }] })).toBe(
      "geminiRefused",
    );
  });

  it("does not take a cut or malformed answer for a reading", async () => {
    expect(await error(answered(JSON.stringify(fakes.bag), "incomplete"))).toBe("geminiFailed");
    expect(await error(answered("{"))).toBe("geminiFailed");
    expect(await error(answered('{"region":"Guji"}'))).toBe("geminiFailed");
  });

  it("says so when Gemini cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await askGemini(BagReading, QUESTION)).toMatchObject({ error: "geminiDown" });
  });
});

describe("geminiSchema", () => {
  it("writes a nullable value as a type list, an enum aside", () => {
    const { properties: bag, $schema } = geminiSchema(BagReading) as {
      properties: Record<string, Record<string, unknown>>;
      $schema?: string;
    };
    expect($schema).toBeUndefined();
    expect(bag.region).toMatchObject({ type: ["string", "null"] });
    expect(bag.region.description).toContain("Origin region");
    expect(bag.weight_g).toEqual({
      type: ["integer", "null"],
      description: "Net weight in grams (250, 1000).",
    });
    expect(bag.roast.anyOf).toHaveLength(2);

    const appliance = geminiSchema(ApplianceReading) as {
      properties: Record<string, Record<string, unknown>>;
    };
    expect(appliance.properties.grind_scale).toMatchObject({
      type: ["object", "null"],
      required: ["min", "max", "major_every"],
    });
  });
});
