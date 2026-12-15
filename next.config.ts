import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

/**
 * Baseline hardening for every response. No script CSP: Next's inline bootstrap
 * scripts would need per-request nonces, which would make every page dynamic.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  },
  // The barcode scanner needs the camera; nothing else does.
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" },
  // Ignored over plain http (local dev); enforced once deployed behind https.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

/**
 * Trying the dev server on a phone through a Cloudflare quick tunnel
 * (`cloudflared tunnel --url http://localhost:3000`). The tunnel forwards `Host: localhost:3000`
 * while the browser is on *.trycloudflare.com, so without these `next dev` refuses its
 * live-reload socket (the page never becomes interactive: every link reloads the page, no
 * transitions) and Server Actions are rejected as cross-origin. Development server only.
 */
const DEV_TUNNELS = ["*.trycloudflare.com"];

export default function config(phase: string): NextConfig {
  const dev = phase === PHASE_DEVELOPMENT_SERVER;
  return {
    // Local e2e runs its own dev server next to yours: Next allows one per build folder, and
    // that server records its route types in its own tsconfig (playwright.config.ts writes it).
    distDir: process.env.NEXT_DIST_DIR || ".next",
    ...(process.env.NEXT_DIST_DIR && { typescript: { tsconfigPath: "tsconfig.e2e.json" } }),
    // The container image (Dockerfile) ships the standalone server only.
    ...(process.env.NEXT_OUTPUT === "standalone" && { output: "standalone" as const }),
    cacheComponents: true,
    partialPrefetching: true,
    poweredByHeader: false,
    async headers() {
      return [{ source: "/:path*", headers: securityHeaders }];
    },
    async redirects() {
      // Guided mode's old address.
      return [{ source: "/recipe/:id/play", destination: "/recipe/:id", permanent: true }];
    },
    ...(dev && {
      allowedDevOrigins: DEV_TUNNELS,
      experimental: { serverActions: { allowedOrigins: DEV_TUNNELS } },
    }),
  };
}
