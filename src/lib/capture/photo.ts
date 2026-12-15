/**
 * Browser side: a photo from the camera or the library → a JPEG data URL, at most 1568 px on
 * its long edge (enough to read a bag; smaller uploads are faster and cheaper).
 */
import { fitWithin } from "./coffee";

/**
 * Server Actions refuse request bodies over 1 MB. A busy photo at 1568 px can pass that as
 * base64, so the quality steps down until the data URL fits, with room for the request.
 */
const MAX_DATA_URL = 900_000;
const QUALITIES = [0.85, 0.72, 0.6, 0.48];

export async function photoToDataUrl(file: Blob): Promise<string> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const { width, height } = fitWithin(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  let url = "";
  for (const q of QUALITIES) {
    url = canvas.toDataURL("image/jpeg", q);
    if (url.length <= MAX_DATA_URL) break;
  }
  return url;
}
