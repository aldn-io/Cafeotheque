/**
 * The list of people photos are read for, with one more address (npm run k8s:invite).
 * @param {string | undefined} guests
 * @param {string | undefined} email
 */
export function addGuest(guests, email) {
  const guest = email?.trim().toLowerCase() ?? "";
  if (!/^[^\s,@]+@[^\s,@]+\.[^\s,@]+$/.test(guest)) throw new Error("Give one e-mail address");
  const list = (guests ?? "").split(",").map((entry) => entry.trim().toLowerCase());
  return [...new Set([...list.filter(Boolean), guest])].join(",");
}
