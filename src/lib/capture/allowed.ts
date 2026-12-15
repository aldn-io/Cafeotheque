/**
 * Whether this address is on the list of people Gemini reads for (CAPTURE_ALLOWED_EMAILS):
 * addresses separated by commas, or * for anyone. An empty list lets nobody through, so a setting
 * left out never opens the key to everyone.
 */
export function isAllowed(email: string | undefined, list: string | undefined): boolean {
  const allowed = (list ?? "").split(",").map((entry) => entry.trim().toLowerCase());
  if (allowed.includes("*")) return true;
  const address = email?.trim().toLowerCase();
  return Boolean(address) && allowed.includes(address!);
}
