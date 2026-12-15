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
  try {
    return toJpeg(bitmap, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}

/** The camera's current picture, whole: more than the viewfinder shows, which crops it. */
export function frameToDataUrl(video: HTMLVideoElement): string {
  if (!video.videoWidth) throw new Error("no picture yet");
  return toJpeg(video, video.videoWidth, video.videoHeight);
}

function toJpeg(source: CanvasImageSource, w: number, h: number): string {
  const { width, height } = fitWithin(w, h);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  ctx.drawImage(source, 0, 0, width, height);
  let url = "";
  for (const q of QUALITIES) {
    url = canvas.toDataURL("image/jpeg", q);
    if (url.length <= MAX_DATA_URL) break;
  }
  return url;
}
