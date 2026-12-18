"use client";

import { useEffect, useState } from "react";
import dial from "@/app/DialScreen.module.css";
import type { Roast } from "@/data/types";
import showcase from "@/data/showcase.json";
import { fill, t } from "@/i18n";
import { dialOrder, dialRotation, markerAngle, nearPointer, rimTicks } from "@/lib/dial";
import { formatGrind, formatNum } from "@/lib/format";
import { OriginLine } from "./Bits";
import styles from "./DialDemo.module.css";

/** How long the dial rests on a coffee before turning to the next. */
const REST = 2800;

/** The mockup's coffees on the dial, by name, with roasters and grind settings
 * (data/showcase.json: demo content, as people would write it, so not in the catalogues). */
const ITEMS = dialOrder(showcase.coffees.map((c) => ({ ...c, roast: c.roast as Roast })));

const TICKS = rimTicks(ITEMS.map((m) => m.name));

/** 0, 1, … the last, then back down: the dial turns one way, then the other. */
function nextIndex(index: number, direction: 1 | -1): [number, 1 | -1] {
  const next = index + direction;
  if (next < 0 || next >= ITEMS.length) return [index - direction, -direction as 1 | -1];
  return [next, direction];
}

/**
 * The desktop page's showcase (DesktopGate): the dial, big, turning by itself from one coffee to
 * the next, and above its pointer the coffee and the grind it keeps for it. Drawn with the app's
 * own disc (DialScreen.module.css), without anything to press; screen readers skip it.
 */
export function DialDemo() {
  const [{ index }, setTurn] = useState<{ index: number; direction: 1 | -1 }>({
    index: 0,
    direction: 1,
  });

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.hidden) return;
      setTurn(({ index, direction }) => {
        const [next, way] = nextIndex(index, direction);
        return { index: next, direction: way };
      });
    }, REST);
    return () => clearInterval(timer);
  }, []);

  const c = ITEMS[index];
  const rotation = dialRotation(index);

  return (
    <div className={styles.show} aria-hidden="true">
      <div key={c.id} className={styles.coffee}>
        <OriginLine coffee={c} num={formatNum(c.num)} />
        <p className={`${styles.name} t-display`}>{c.name}</p>
        <p className={styles.roast}>
          {fill(t.dial.roasterRoast, {
            roaster: c.roaster,
            roast: t.roast[c.roast],
          })}
        </p>
      </div>

      <div className={styles.readout}>
        <span className="t-label-s muted">{t.common.grind}</span>
        <span key={c.id} className={`${styles.grind} ${styles.coffee} t-figure`}>
          {c.grind === null ? t.common.preGround : formatGrind(c.grind)}
        </span>
        <svg width="27" height="21" viewBox="0 0 18 14" className={styles.pointer}>
          <path d="M0 0h18L9 14z" fill="var(--accent)" />
        </svg>
      </div>

      <div className={styles.stage}>
        <div className={styles.scale}>
          <div className={dial.dial} style={{ transform: `rotate(${rotation}deg)` }}>
            {TICKS.filter((tick) => nearPointer(tick.deg, rotation)).map((tick) => (
              <div
                key={tick.deg}
                className={dial.tick}
                data-major={tick.major}
                style={{ transform: `rotate(${tick.deg}deg)` }}
              >
                {tick.label !== undefined && <span className={dial.tickNumber}>{tick.label}</span>}
              </div>
            ))}
            {ITEMS.map((m, k) => (
              <div
                key={m.id}
                className={dial.marker}
                style={{ transform: `rotate(${markerAngle(k)}deg)` }}
              >
                <span
                  className={`${dial.markerButton} ${styles.marker} t-figure`}
                  data-current={k === index || undefined}
                >
                  {m.shortCode}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
