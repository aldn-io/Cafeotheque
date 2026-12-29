import "server-only";
import { cacheLife, cacheTag, io, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { bumpDevRevision, devRevisionEnabled } from "./dev-revision";
import { isDialOrder, type DialOrder } from "./dial";
import { createClient } from "./supabase/server";

export interface CurrentUser {
  id: string;
  email: string;
  firstName: string | null;
  /** How the dial lines coffees up. */
  dialOrder: DialOrder;
}

/** Cache tags for session-derived data; Server Actions expire them with invalidate(). */
export const TAGS = {
  profile: "profile",
  collection: "collection",
  equipment: "equipment",
  recipes: "recipes",
  tastings: "tastings",
  kit: "kit",
} as const;

export type Tag = (typeof TAGS)[keyof typeof TAGS];

/**
 * After a write, in a Server Action: expire these tags, so this response and every later read
 * see the write. (Development also works around a `next dev` cache bug: lib/dev-revision.ts.)
 */
export function invalidate(...tags: Tag[]) {
  for (const tag of tags) updateTag(tag);
  if (devRevisionEnabled) bumpDevRevision();
}

/**
 * The signed-in user. Reads the session cookie, so callers sit behind <Suspense>.
 * `use cache: private` keeps it per browser session and lets Next prefetch authenticated
 * screens, which the view-transition morphs need.
 */
export async function getCurrentUser(): Promise<CurrentUser> {
  "use cache: private";
  cacheTag(TAGS.profile);
  cacheLife({ stale: 300 });

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/sign-in");

  const { data: profile } = await supabase
    .from("profiles")
    .select("first_name, dial_order")
    .eq("id", claims.sub)
    .maybeSingle();

  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : "",
    firstName: profile?.first_name ?? null,
    dialOrder: isDialOrder(profile?.dial_order) ? profile.dial_order : "name",
  };
}

/** Like getCurrentUser, but a first name is required (it signs recipes): asks for it once. */
export async function requireProfile(): Promise<CurrentUser & { firstName: string }> {
  const user = await getCurrentUser();
  if (user.firstName) return { ...user, firstName: user.firstName };

  // The cached answer can predate the name just saved (in development Next serves a private
  // result once more while refreshing it). Only a missing name is re-read, so this runs once.
  // io(): keeps this uncached read (Supabase checks token expiry with Date.now()) out of prerenders.
  await io();
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("first_name")
    .eq("id", user.id)
    .maybeSingle();
  if (!data?.first_name) redirect("/welcome");
  return { ...user, firstName: data.first_name };
}
