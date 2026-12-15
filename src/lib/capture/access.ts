import "server-only";
import { canSendAccessRequests } from "@/lib/mail";
import { isAllowed } from "./allowed";

/**
 * What someone can do with photos: have them read, ask for it, or neither (nobody is set to
 * receive requests). Only what the screens show: takeCaptureCall checks again at each photo.
 */
export type PhotoAccess = "allowed" | "ask" | "none";

export function photoAccess(email: string): PhotoAccess {
  if (isAllowed(email, process.env.CAPTURE_ALLOWED_EMAILS)) return "allowed";
  return canSendAccessRequests() ? "ask" : "none";
}
