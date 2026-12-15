/** Stands for this site while a path is resolved; never shown. */
const HERE = "https://here.invalid";

/**
 * Only same-site paths are allowed after sign-in (no open redirect via ?next=). The path is
 * resolved as a browser would (tabs and newlines dropped, "\" read as "/"), so "/\t/evil.example"
 * is seen for what the browser makes of it: "//evil.example", another site.
 */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/")) return "/";
  let url: URL;
  try {
    url = new URL(next, HERE);
  } catch {
    return "/";
  }
  // "/.//evil.example" stays here, but its path alone, "//evil.example", would not.
  if (url.origin !== HERE || url.pathname.startsWith("//")) return "/";
  return url.pathname + url.search + url.hash;
}

/**
 * Redirect to an in-app path with a relative Location. Behind a tunnel or reverse proxy the
 * server can see its own host (localhost:3000), not the one in the browser's address bar, so
 * an absolute URL built from the request would send the browser to the wrong place.
 */
export function localRedirect(path: string): Response {
  return new Response(null, { status: 307, headers: { Location: safeNext(path) } });
}
