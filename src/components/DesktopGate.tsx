"use client";

import { useEffect, useSyncExternalStore } from "react";
import { fill, t } from "@/i18n";
import { DESKTOP_QUERY, qrPath } from "@/lib/desktop";
import { DialDemo } from "./DialDemo";
import styles from "./DesktopGate.module.css";

function subscribe(onChange: () => void) {
  const query = matchMedia(DESKTOP_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

const isDesktop = () => matchMedia(DESKTOP_QUERY).matches;

const FEATURES = [t.desktop.dial, t.desktop.recipes, t.desktop.label];

/**
 * On a computer, the page that sends the app to a phone: what the app is and the app's address,
 * as a QR code and as text, beside the dial, big, turning by itself (DialDemo). Drawn on the client once DESKTOP_QUERY matches, so phones
 * never get its markup; until then DesktopGate.module.css already hides the app on a computer.
 *
 * It is the same page whatever address was opened, so it always shows the site's root (never a
 * path or query typed into the bar) and puts the root back in the bar: a signed-out visitor is
 * sent to /sign-in by the proxy, which a computer has no use for.
 */
export function DesktopGate() {
  const desktop = useSyncExternalStore(subscribe, isDesktop, () => false);

  useEffect(() => {
    if (desktop && location.pathname + location.search !== "/") history.replaceState(null, "", "/");
  }, [desktop]);

  if (!desktop) return null;

  const url = `${location.origin}/`;
  const { size, d } = qrPath(url);
  return (
    <main className={styles.gate}>
      <section className={styles.about}>
        <p className="t-label">{t.common.brand}</p>
        <h1 className={`${styles.title} t-display`}>{t.meta.description}</h1>
        <p className={styles.lead}>{fill(t.desktop.lead, { app: t.meta.appName })}</p>
        <dl className={styles.features}>
          {FEATURES.map((feature) => (
            <div key={feature.name} className={styles.feature}>
              <dt className="t-label-s muted">{feature.name}</dt>
              <dd>{feature.text}</dd>
            </div>
          ))}
        </dl>
        <div className={styles.try}>
          <svg
            className={styles.qr}
            viewBox={`0 0 ${size} ${size}`}
            role="img"
            aria-label={fill(t.desktop.qr, { url })}
          >
            <path d={d} fill="currentColor" shapeRendering="crispEdges" />
          </svg>
          <div>
            <h2 className={`${styles.tryTitle} t-display`}>{t.desktop.try}</h2>
            <p className={styles.scan}>{t.desktop.scan}</p>
            <p className={styles.address}>
              <span className="t-label-s muted">{t.desktop.address}</span>
              <span className={`${styles.url} t-label`}>{location.host}</span>
            </p>
          </div>
        </div>
      </section>
      <div className={styles.demo}>
        <DialDemo />
      </div>
    </main>
  );
}
