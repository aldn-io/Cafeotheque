import { randomUUID } from "node:crypto";
import type { Browser, BrowserContext } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

/** Local Supabase as admin (service key from .env.local). */
export function admin() {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });
}

/**
 * A brand-new account, unique to this call (browser projects run side by side), with an
 * optional first name. Photos are read for @cafeotheque.test only (scripts/seed.ts), not for
 * @elsewhere.test. The seed deletes every e2e-* account, and what they added, next run.
 */
export async function newAccount(
  prefix: string,
  firstName: string | null = null,
  domain = "cafeotheque.test",
) {
  const email = `e2e-${prefix}-${randomUUID().slice(0, 8)}@${domain}`;
  const db = admin();
  const { data, error } = await db.auth.admin.createUser({ email, email_confirm: true });
  if (error) throw error;
  if (firstName) {
    const { error: e } = await db
      .from("profiles")
      .update({ first_name: firstName })
      .eq("id", data.user.id);
    if (e) throw e;
  }
  return { email, id: data.user.id };
}

/** One-time sign-in path for `email` through the app's own e-mail link route. */
export async function signInPath(email: string, next?: string) {
  const { data, error } = await admin().auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw error;
  const path = `/auth/confirm?token_hash=${data.properties.hashed_token}&type=magiclink`;
  return next ? `${path}&next=${encodeURIComponent(next)}` : path;
}

/** Signs `email` in from a throwaway context and returns its session, for `storageState`. */
export async function sessionFor(browser: Browser, baseURL: string, email: string) {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await page.goto(await signInPath(email));
  await page.waitForURL((url) => url.pathname === "/");
  const state = await context.storageState();
  await context.close();
  return state;
}

/** Opened by the test under way: a worker runs one test at a time. */
const opened: BrowserContext[] = [];

/** A page signed in as `email`. The file must call `test.afterEach(closeSessions)`. */
export async function pageAs(browser: Browser, baseURL: string, email: string) {
  const context = await browser.newContext({
    storageState: await sessionFor(browser, baseURL, email),
  });
  opened.push(context);
  return context.newPage();
}

/**
 * Closes what `pageAs` opened. Playwright only closes its own `page`: left open, each page keeps
 * its WebKit process until the worker ends, 8 GB in all by the end of the suite instead of 2.
 */
export async function closeSessions() {
  await Promise.all(opened.splice(0).map((context) => context.close()));
}
