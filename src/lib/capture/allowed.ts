/**
 * Whether this address is on the list of people photos are read for (CAPTURE_ALLOWED_EMAILS):
 * addresses separated by commas, @example.com for a whole domain, or * for anyone. An empty list
 * lets nobody through, so a setting left out never opens the key to everyone.
 */
export function isAllowed(email: string | undefined, list: string | undefined): boolean {
  const allowed = (list ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  if (allowed.includes("*")) return true;
  const address = email?.trim().toLowerCase() ?? "";
  const at = address.lastIndexOf("@");
  return at > 0 && (allowed.includes(address) || allowed.includes(address.slice(at)));
}
