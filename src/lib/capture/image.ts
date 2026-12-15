import "server-only";

/** A ceiling on what is accepted; the client already downscales to 1568 px. */
const MAX_BYTES = 5 * 1024 * 1024;

/** `data:image/jpeg;base64,…` from the client → an image block's source, or null if unusable. */
export function parseImageDataUrl(dataUrl: unknown) {
  if (typeof dataUrl !== "string") return null;
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) return null;
  const bytes = Math.floor((m[2].length * 3) / 4);
  if (bytes > MAX_BYTES) return null;
  return { mediaType: m[1] as "image/jpeg" | "image/png" | "image/webp", data: m[2] };
}
