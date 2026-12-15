/**
 * One question to Gemini (Interactions API), answered in a Zod schema's shape. Every failure is an
 * error key, shown in the app's language, next to the manual form. No key or model here: vision.ts
 * gives them.
 */
import { z } from "zod";
import type { ErrorKey } from "@/i18n";
import type { CaptureResult } from "./schemas";

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";
const API_REVISION = "2026-05-20";
const TIMEOUT_MS = 45_000;

export type GeminiPart =
  { type: "text"; text: string } | { type: "image"; mime_type: string; data: string };

export interface GeminiQuestion {
  key: string;
  model: string;
  thinking: "low" | "medium" | "high";
  system: string;
  input: GeminiPart[];
}

interface Interaction {
  status?: string;
  steps?: { type?: string; content?: { type?: string; text?: string }[] }[];
  errors?: ApiError[];
}
interface ApiError {
  code?: string;
  message?: string;
}

/** Codes that say the model declined to answer, rather than that something broke. */
const DECLINED = /safety|prohibited|blocked|recitation/i;

const failed = (error: ErrorKey) => ({ ok: false, error, fallback: "manual" }) as const;

export async function askGemini<S extends z.ZodType>(
  schema: S,
  q: GeminiQuestion,
): Promise<CaptureResult<z.infer<S>>> {
  let status: number;
  let body: Interaction & { error?: ApiError };
  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": q.key,
        "Api-Revision": API_REVISION,
      },
      body: JSON.stringify({
        model: q.model,
        store: false, // kept on Google's side otherwise
        system_instruction: q.system,
        input: q.input,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: geminiSchema(schema),
        },
        generation_config: { thinking_level: q.thinking, max_output_tokens: 8000 },
      }),
    });
    status = response.status;
    // A gateway in between may answer an error in HTML.
    body = await response.json().catch(() => ({}));
  } catch (error) {
    console.error("[capture] Gemini not reached:", error instanceof Error ? error.message : error);
    return failed("geminiDown");
  }

  const problem = body.error ?? body.errors?.[0];
  if (status !== 200 || body.status !== "completed") {
    console.error(
      "[capture] Gemini call failed:",
      status,
      body.status ?? "",
      problem?.code ?? "",
      problem?.message ?? "",
    );
    return failed(errorKey(status, problem));
  }

  const text = (body.steps ?? [])
    .filter((s) => s.type === "model_output")
    .flatMap((s) => s.content ?? [])
    .filter((c) => c.type === "text")
    .map((c) => c.text ?? "")
    .join("");
  const answer = schema.safeParse(parseJson(text));
  if (!answer.success) {
    console.error("[capture] Gemini answered outside the schema:", answer.error.message);
    return failed("geminiFailed");
  }
  return { ok: true, value: answer.data };
}

function errorKey(status: number, problem: ApiError | undefined): ErrorKey {
  const said = `${problem?.code ?? ""} ${problem?.message ?? ""}`;
  if (DECLINED.test(problem?.code ?? "")) return "geminiRefused";
  if (status === 401 || status === 403 || /api.?key/i.test(said)) return "geminiKeyRefused";
  if (status === 429) return "geminiBusy";
  if (status >= 500) return "geminiDown";
  if (status === 400 && /image/i.test(said)) return "geminiPhotoUnreadable";
  return "geminiFailed";
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

type Json = { [key: string]: unknown };

/** The JSON Schema sent: a nullable value is written the way Gemini documents it, as a type list. */
export function geminiSchema(schema: z.ZodType): Json {
  const json = z.toJSONSchema(schema, {
    override({ jsonSchema }) {
      const s = jsonSchema as Json;
      // Zod bounds every integer by what a JavaScript number holds: noise for the model.
      if (s.maximum === Number.MAX_SAFE_INTEGER) delete s.maximum;
      if (s.minimum === Number.MIN_SAFE_INTEGER) delete s.minimum;

      const options = s.anyOf as Json[] | undefined;
      const value = options?.find((o) => o.type !== "null");
      // An enum stays an anyOf: null is not one of its values.
      if (options?.length === 2 && value && typeof value.type === "string" && !value.enum) {
        if (options.some((o) => o.type === "null")) {
          delete s.anyOf;
          Object.assign(s, { ...value, ...s, type: [value.type, "null"] });
        }
      }
    },
  }) as Json;
  delete json.$schema;
  return json;
}
