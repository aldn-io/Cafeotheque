import "server-only";
import type { ErrorKey } from "@/i18n";
import { createClient } from "@/lib/supabase/server";
import { isAllowed } from "./allowed";

/**
 * Takes one Gemini call for this user, or says why not: they are not on the list
 * (CAPTURE_ALLOWED_EMAILS), or had their 20 of the last 24 hours (counted in Postgres by
 * take_capture_call). Null means: call Gemini. The address comes from the verified session, and
 * signing in takes a code sent to it.
 */
export async function takeCaptureCall(
  kind: "bag" | "appliance" | "registry",
): Promise<ErrorKey | null> {
  const supabase = await createClient();
  const { data: session } = await supabase.auth.getClaims();
  if (!isAllowed(session?.claims?.email, process.env.CAPTURE_ALLOWED_EMAILS)) {
    return "captureNotAllowed";
  }
  const { data, error } = await supabase.rpc("take_capture_call", { p_kind: kind });
  if (error) console.error("[capture] limit check failed:", error.message);
  return data === true ? null : "captureLimit";
}
