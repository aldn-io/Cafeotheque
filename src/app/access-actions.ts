"use server";

import type { ErrorKey } from "@/i18n";
import { requireProfile } from "@/lib/auth";
import { photoAccess } from "@/lib/capture/access";
import { sendAccessRequest } from "@/lib/mail";
import { limiter } from "@/lib/rate-limit";

const DAY_MS = 24 * 3_600_000;
const perPerson = limiter(3, DAY_MS);
/** Anyone can make an account: this protects the owner's inbox and the mail quota. */
const inAll = limiter(20, DAY_MS);

/** "Ask for access": an e-mail to the app's owner, about the signed-in person only. */
export async function askForPhotoAccess(): Promise<{ error?: ErrorKey }> {
  const user = await requireProfile();
  if (photoAccess(user.email) !== "ask") return { error: "accessNotSent" };
  if (!perPerson(user.id) || !inAll("all")) return { error: "accessLimit" };
  try {
    await sendAccessRequest(user);
  } catch (error) {
    console.error("[access] request not sent:", error instanceof Error ? error.message : error);
    return { error: "accessNotSent" };
  }
  return {};
}
