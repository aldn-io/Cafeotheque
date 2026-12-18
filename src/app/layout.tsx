import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { LOCALE, t } from "@/i18n";
import { Instrument_Serif, Inter, JetBrains_Mono } from "next/font/google";
import Script from "next/script";
import { DesktopGate } from "@/components/DesktopGate";
import desktop from "@/components/DesktopGate.module.css";
import { TransitionGuard } from "@/components/Transitions";
import "./globals.css";

// Display face: Instrument Serif is italic-only in this design.
const serif = Instrument_Serif({
  weight: "400",
  style: "italic",
  subsets: ["latin"],
  variable: "--font-serif",
  display: "swap",
});

// Variable fonts: the full weight axis is loaded (mono uses 400/500, body 400/500/600).
const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

const sans = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: t.meta.appName,
  description: t.meta.description,
  appleWebApp: { capable: true, title: t.meta.shortName, statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#e9e3d8",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang={LOCALE} className={`${serif.variable} ${mono.variable} ${sans.variable}`}>
      <body>
        <TransitionGuard />
        {/* The app is for phones: on a computer it gives way to DesktopGate. */}
        <div className={desktop.app}>{children}</div>
        {/* It reads the path, known only at request time: it must not hold up prerendering. */}
        <Suspense>
          <DesktopGate />
        </Suspense>
        {/* coffee.aldn.io, the old address, is counted while it still answers. */}
        <Script
          src="https://stats.aldn.io/script.js"
          data-website-id="324d6b49-2e07-460e-a101-736ac42da6ea"
          data-domains="cafeotheque.aldn.io,coffee.aldn.io"
          data-exclude-search="true"
          data-exclude-hash="true"
        />
      </body>
    </html>
  );
}
