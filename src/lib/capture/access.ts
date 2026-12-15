import "server-only";
import { isInvitedToCapture } from "@/data/repo";
import { canSendAccessRequests } from "@/lib/mail";

/**
 * What the signed-in person can do with photos: have them read, ask for it, or neither (nobody is
 * set to receive requests). Only what the screens show: takeCaptureCall checks at each photo.
 */
export type PhotoAccess = "allowed" | "ask" | "none";

export async function photoAccess(): Promise<PhotoAccess> {
  if (await isInvitedToCapture()) return "allowed";
  return canSendAccessRequests() ? "ask" : "none";
}
