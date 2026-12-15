import "server-only";
import type { ErrorKey } from "@/i18n";
import { createClient } from "@/lib/supabase/server";

/**
 * Takes one Gemini call for this user, or says why not: they are not invited (capture_invited), or
 * had their 20 of the last 24 hours (take_capture_call). Both are answered by Postgres, for the
 * signed-in user. Null means: call Gemini.
 */
export async function takeCaptureCall(
  kind: "bag" | "appliance" | "registry",
): Promise<ErrorKey | null> {
  const supabase = await createClient();
  const invited = await supabase.rpc("capture_invited");
  if (invited.error) console.error("[capture] invitation not checked:", invited.error.message);
  if (invited.data !== true) return "captureNotAllowed";
  const { data, error } = await supabase.rpc("take_capture_call", { p_kind: kind });
  if (error) console.error("[capture] limit check failed:", error.message);
  return data === true ? null : "captureLimit";
}
