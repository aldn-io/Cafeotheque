"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { CheckIcon } from "@/components/icons";
import { fill, t } from "@/i18n";
import { frameToDataUrl } from "@/lib/capture/photo";
import { useDesktop } from "@/lib/desktop";
import { haptic } from "@/lib/lift";
import styles from "./capture.module.css";

/** A read code stays on screen at least this long, even when the lookup answers at once. */
const HOLD_MS = 900;

/**
 * Resolves once the camera's picture has settled: frames are coming, three in a row at the same
 * size. Until then the picture stays hidden. Gives up waiting after `timeout`.
 */
function settled(video: HTMLVideoElement, timeout = 1200): Promise<void> {
  return new Promise((resolve) => {
    let frames = 0;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      video.removeEventListener("resize", restart);
      resolve();
    };
    const restart = () => (frames = 0);
    const timer = setTimeout(finish, timeout);
    video.addEventListener("resize", restart);
    const next = () => {
      if (finished) return;
      if (video.videoWidth > 0 && ++frames >= 3) return finish();
      if ("requestVideoFrameCallback" in video) video.requestVideoFrameCallback(next);
      else requestAnimationFrame(next);
    };
    next();
  });
}

/** Calls `draw` on each new frame of the video (each repaint where frame callbacks are missing). */
function onFrames(video: HTMLVideoElement, draw: () => void): () => void {
  let id = 0;
  let live = true;
  const frame = () => {
    if (!live) return;
    draw();
    id =
      "requestVideoFrameCallback" in video
        ? video.requestVideoFrameCallback(frame)
        : requestAnimationFrame(frame);
  };
  frame();
  return () => {
    live = false;
    if ("cancelVideoFrameCallback" in video) video.cancelVideoFrameCallback(id);
    cancelAnimationFrame(id);
  };
}

/**
 * Draws the video's current frame over the whole canvas, cropped to fill it (object-fit: cover,
 * computed here). iOS Safari draws a camera <video> letterboxed for its first frames whatever its
 * object-fit says, so the picture shown is this canvas, never the video itself.
 */
function drawCover(video: HTMLVideoElement, canvas: HTMLCanvasElement) {
  const { videoWidth: vw, videoHeight: vh } = video;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const cw = Math.round(canvas.clientWidth * ratio);
  const ch = Math.round(canvas.clientHeight * ratio);
  if (!vw || !vh || !cw || !ch) return;
  if (canvas.width !== cw || canvas.height !== ch) {
    canvas.width = cw;
    canvas.height = ch;
  }
  const scale = Math.max(cw / vw, ch / vh);
  const w = vw * scale;
  const h = vh * scale;
  canvas.getContext("2d")?.drawImage(video, (cw - w) / 2, (ch - h) / 2, w, h);
}

export type CameraState = "starting" | "live" | "unavailable";

export interface CameraHandle {
  /** The picture right now, as a JPEG data URL. Throws when there is none. */
  take: () => string;
}

/**
 * The back camera, for both CODE and PHOTO: one stream, so changing mode neither restarts it nor
 * asks for permission again. PHOTO (`scanning` off) only shows the picture: the screen's button
 * takes it (`take`), and `held` freezes it while it is read.
 * CODE mode: scanning for EAN / UPC barcodes. Uses the browser's BarcodeDetector
 * when present, else the zxing-wasm ponyfill (served from /zxing, loaded only here).
 * The picture (a canvas fed by the hidden video) fades in once settled. A read code freezes it under
 * a confirmation (a flash, the brackets closing in, the code) until the lookup has answered; the
 * same code still in view is not read again.
 * The camera stops when the screen is left (Next keeps hidden routes mounted: effects clean up),
 * and is not asked for while a computer hides the app (DesktopGate).
 */
export function CameraScanner({
  ref,
  onCode,
  scanning,
  paused,
  held,
  fallback,
  onState,
}: {
  ref?: Ref<CameraHandle>;
  onCode: (code: string) => void | Promise<void>;
  /** CODE mode. */
  scanning: boolean;
  /** A lookup is under way: codes wait. */
  paused: boolean;
  /** PHOTO mode: the photo was taken, the picture stays on it. */
  held: boolean;
  fallback: React.ReactNode;
  /** Unavailable (no camera, or permission refused): the screen offers another way. */
  onState: (state: CameraState) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onCodeRef = useRef(onCode);
  const pausedRef = useRef(paused || !scanning);
  const lastRef = useRef<string | null>(null);
  /** The picture is frozen on a code just read. */
  const frozenRef = useRef(false);
  const [state, setState] = useState<CameraState>("starting");
  const [caught, setCaught] = useState<string | null>(null);
  // Hidden until known: nobody is asked for a camera they would not see.
  const hidden = useDesktop(true);

  const onStateRef = useRef(onState);
  useEffect(() => {
    onCodeRef.current = onCode;
    pausedRef.current = paused || !scanning;
    onStateRef.current = onState;
  }, [onCode, paused, scanning, onState]);

  useEffect(() => onStateRef.current(state), [state]);

  // Back from PHOTO, the same code can be read again.
  useEffect(() => {
    if (!scanning) lastRef.current = null;
  }, [scanning]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || state !== "live") return;
    if (held) video.pause();
    // A code in view from the start can be read before this first runs: it keeps its frozen picture.
    else if (video.paused && !frozenRef.current) video.play().catch(() => undefined);
  }, [held, state]);

  useImperativeHandle(ref, () => ({
    take() {
      if (!videoRef.current) throw new Error("no camera");
      return frameToDataUrl(videoRef.current);
    },
  }));

  useEffect(() => {
    if (hidden) return;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopDrawing: (() => void) | undefined;
    let stopped = false;

    /** Freezes the picture under the confirmation until the lookup answers, then goes on. */
    async function confirm(video: HTMLVideoElement, code: string) {
      frozenRef.current = true;
      video.pause();
      setCaught(code);
      haptic(30);
      const since = Date.now();
      await Promise.resolve(onCodeRef.current(code)).catch(() => undefined);
      await new Promise((r) => setTimeout(r, Math.max(0, HOLD_MS - (Date.now() - since))));
      frozenRef.current = false;
      if (stopped) return;
      setCaught(null);
      await video.play().catch(() => undefined);
    }

    (async () => {
      const video = videoRef.current;
      if (!video || !navigator.mediaDevices?.getUserMedia) return setState("unavailable");
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          // Sharp enough to read the small print on a bag (the default is often 640 × 480).
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
      } catch {
        return setState("unavailable"); // denied, or no camera
      }
      if (stopped) return stream.getTracks().forEach((t) => t.stop());
      video.srcObject = stream;
      await video.play().catch(() => undefined);
      const canvas = canvasRef.current;
      if (canvas) stopDrawing = onFrames(video, () => drawCover(video, canvas));
      await settled(video);
      if (stopped) return;
      setState("live");

      const { BarcodeDetector, setZXingModuleOverrides } =
        await import("barcode-detector/ponyfill");
      setZXingModuleOverrides({
        locateFile: (path: string, prefix: string) =>
          path.endsWith(".wasm") ? "/zxing/zxing_reader.wasm" : prefix + path,
      });
      const detector = new BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });

      const tick = async () => {
        if (stopped) return;
        if (!pausedRef.current && video.readyState >= 2) {
          let code: string | undefined;
          try {
            const [found] = await detector.detect(video);
            code = found?.rawValue;
          } catch {
            // a frame that could not be decoded: try the next one
          }
          // The mode may have changed while the frame was decoded.
          if (code && code !== lastRef.current && !stopped && !pausedRef.current) {
            lastRef.current = code;
            await confirm(video, code);
          }
        }
        timer = setTimeout(tick, 300);
      };
      tick();
    })();

    return () => {
      stopped = true;
      clearTimeout(timer);
      stopDrawing?.();
      stream?.getTracks().forEach((t) => t.stop());
      // Shown again, it starts over: the picture hidden until it has settled, no code held.
      setState("starting");
      setCaught(null);
    };
  }, [hidden]);

  if (state === "unavailable") return <>{fallback}</>;
  return (
    <div
      className={styles.camera}
      data-live={state === "live" || undefined}
      data-caught={caught ? "" : undefined}
    >
      <video ref={videoRef} muted playsInline className={styles.source} aria-hidden="true" />
      <canvas ref={canvasRef} className={styles.video} aria-hidden="true" />
      {scanning && (
        <svg aria-hidden="true" viewBox="0 0 210 120" className={styles.frame} fill="none">
          <path
            d="M30 30V14h16M180 30V14h-16M30 90v16h16M180 90v16h-16"
            stroke="var(--accent)"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path d="M24 60h162" stroke="var(--accent)" strokeWidth="2" className={styles.scanline} />
        </svg>
      )}
      {held && <div className={styles.flash} aria-hidden="true" />}
      {caught && (
        <div key={caught} className={styles.caught} aria-hidden="true">
          <div className={styles.flash} />
          <div className={styles.chip}>
            <span className={`${styles.chipHead} t-label`}>
              <CheckIcon />
              {t.addCoffee.codeRead}
            </span>
            <span className={`${styles.digits} t-figure`}>{caught}</span>
          </div>
        </div>
      )}
      <p className="visually-hidden" role="status">
        {caught ? fill(t.addCoffee.codeReadAloud, { code: caught }) : ""}
      </p>
    </div>
  );
}
