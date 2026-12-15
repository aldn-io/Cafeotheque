"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { OriginLine, TwoLines } from "@/components/Bits";
import { IconButton } from "@/components/Buttons";
import {
  ArrowRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  MinusIcon,
  PlusIcon,
  SortIcon,
} from "@/components/icons";
import { Screen } from "@/components/Screen";
import { Shared } from "@/components/Transitions";
import type { Roast } from "@/data/types";
import {
  detent,
  DIAL_ORDERS,
  dialOrder,
  dialRotation,
  indexAt,
  indexKey,
  markerAngle,
  nearPointer,
  nudgeGrind,
  rimTicks,
  rotationBounds,
  type DialOrder,
} from "@/lib/dial";
import { settle } from "@/lib/capture/settle";
import { formatGrind, formatNum } from "@/lib/format";
import { fill, t } from "@/i18n";
import { fitVar } from "@/lib/fit";
import { ADD_COFFEE, haptic, useSurfaceDrag, type Turn } from "@/lib/lift";
import { DIAL_NAME, FORWARD, shared } from "@/lib/transitions";
import { setDialOrder, setGrind } from "./actions";
import styles from "./DialScreen.module.css";

/** Degrees of dial rotation per pixel dragged. */
const DEG_PER_PX = 0.35;
/** A grind setting is saved once the − / + have been left alone this long. */
const SAVE_DELAY = 700;
/** The longest a link waits for the grind to be saved. */
const SAVE_WAIT = 3000;

export interface DialCoffee {
  id: string;
  num: number;
  shortCode: string;
  name: string;
  region: string;
  country: string;
  /** "" when unknown. */
  roaster: string;
  roast: Roast;
  /** My grind setting for it: what the dial answers. Null: pre-ground, nothing to set. */
  grind: number | null;
}

export type DialScreenProps = {
  items: DialCoffee[];
  /** The ends of my grinder's scale, for the − / +. */
  scale: { min: number; max: number };
  /** How I line coffees up: by name or by roaster (my profile). */
  order: DialOrder;
  initialId: string;
  initial: string;
};

export function DialScreen(props: DialScreenProps) {
  return props.items.length ? (
    <DialWithCoffees {...props} />
  ) : (
    <EmptyDial initial={props.initial} />
  );
}

/** No coffee yet (not in the mockup): the dial waits for a first bag. */
function EmptyDial({ initial }: { initial: string }) {
  const { latched, zone, go } = useSurfaceDrag({ direction: "up" });
  return (
    <Screen fit="fixed" bare>
      <Header initial={initial} />
      <section className={styles.info}>
        <p className="t-label muted">{t.dial.emptyLabel}</p>
        <h1 className={`${styles.region} t-display`} style={fitVar(t.dial.emptyTitle)}>
          {t.dial.emptyTitle}
        </h1>
        <p className={styles.roaster}>{t.dial.emptyHint}</p>
      </section>
      <div className={styles.dialZone} style={{ viewTransitionName: DIAL_NAME }} {...zone}>
        <div className={styles.dial} data-dragging={false} aria-hidden="true" />
        <LiftHint latched={latched} onClick={go} />
      </div>
    </Screen>
  );
}

/** Brand line, and the avatar that opens the profile. Held in place on the way to a coffee's
 * recipes, whose top row sits at the same height. */
function Header({ initial }: { initial: string }) {
  return (
    <Shared name={shared.masthead} hold>
      <header className={styles.header}>
        <span className="t-label">{t.common.brand}</span>
        <Link
          href="/profile"
          transitionTypes={FORWARD}
          aria-label={t.dial.openProfile}
          className={`${styles.avatar} t-display`}
        >
          {initial}
        </Link>
      </header>
    </Shared>
  );
}

/** "Swipe up to add", under the dial. Also a link: a tap, the keyboard or a screen reader lifts
 * (and without the page around it, it simply opens /add). */
function LiftHint({
  latched,
  onClick,
}: {
  latched: boolean;
  onClick: (e: MouseEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <Link
      href={ADD_COFFEE}
      draggable={false}
      className={styles.hint}
      data-latched={latched || undefined}
      data-view-focus
      onClick={onClick}
    >
      <ChevronUpIcon />
      <span className="t-label-s">{latched ? t.dial.release : t.dial.swipeUp}</span>
    </Link>
  );
}

function DialWithCoffees({ items, scale, order: savedOrder, initialId, initial }: DialScreenProps) {
  // One stop per coffee, from A to Z, by name or by roaster (lib/dial.ts).
  const [order, setOrder] = useState(savedOrder);
  const ordered = dialOrder(items, order);
  const [at, setIndex] = useState(() =>
    Math.max(
      0,
      ordered.findIndex((c) => c.id === initialId),
    ),
  );
  // A coffee taken off the dial elsewhere (its recipes page): the next one comes under the pointer.
  const index = Math.min(at, ordered.length - 1);
  /** The order was switched here: the disc is redrawn, its coffees fade in around the pointer. */
  const [reordered, setReordered] = useState(false);
  const [orderFailed, setOrderFailed] = useState(false);
  /** Rotation while the user turns the dial by hand; null when at rest. */
  const [dragRotation, setDragRotation] = useState<number | null>(null);
  const markerRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const c = ordered[index];
  const n = ordered.length;
  const dialTicks = rimTicks(ordered.map((m) => indexKey(m, order)));
  const { grind, nudge, failed, beforeLeaving } = useGrind(c, scale);
  const router = useRouter();
  const restRotation = dialRotation(index);
  const rotation = dragRotation ?? restRotation;

  function select(k: number, focusMarker = false) {
    const next = (k + n) % n;
    setIndex(next);
    if (focusMarker) markerRefs.current[next]?.focus();
  }

  /** The sort switch: the coffee under the pointer stays there, its neighbours change. */
  function sortBy(next: DialOrder) {
    if (next === order) return;
    const k = dialOrder(items, next).findIndex((m) => m.id === c.id);
    haptic(4);
    setOrder(next);
    setIndex(Math.max(0, k));
    setReordered(true);
    setOrderFailed(false);
    void settle(setDialOrder(next), { error: "noAnswer" as const }).then(
      (r) => r.error && setOrderFailed(true),
    );
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const inMarker = (e.target as HTMLElement).dataset.marker !== undefined;
    const keys: Record<string, number> = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      Home: 0,
      End: n - 1,
    };
    if (e.key in keys) {
      e.preventDefault();
      select(keys[e.key], inMarker);
    }
  }

  // Turning by hand: a sideways drag turns the dial in notches, one coffee per notch (a tick
  // as each one passes the pointer); letting go settles on the coffee under the pointer.
  // (An upward drag on the same zone lifts the dial instead: lib/lift.ts.)
  const turnFrom = useRef({ rotation: 0, dx: 0 });
  const turned = (dx: number) => {
    const { min, max } = rotationBounds(n);
    return Math.max(min, Math.min(max, turnFrom.current.rotation + dx * DEG_PER_PX));
  };
  const turn: Turn = {
    begin() {
      turnFrom.current = { rotation: restRotation, dx: 0 };
    },
    move(dx) {
      turnFrom.current.dx = dx;
      const raw = turned(dx);
      setDragRotation(detent(raw));
      const under = indexAt(raw, n);
      if (under !== index) {
        haptic(4);
        setIndex(under);
      }
    },
    end() {
      select(indexAt(turned(turnFrom.current.dx), n));
      setDragRotation(null);
    },
  };
  const { latched, zone, go } = useSurfaceDrag({ direction: "up", turn });

  return (
    <Screen fit="fixed" bare>
      <Header initial={initial} />

      <section className={styles.info} aria-live="polite">
        {/* The coffee's page repeats this block at the same height: it holds still between them. */}
        <Shared name={shared.coffee(c.id)} hold>
          <div>
            <OriginLine coffee={c} num={formatNum(c.num)} />
            <h1 className={`${styles.region} t-display`} style={fitVar(c.name)}>
              <TwoLines>{c.name}</TwoLines>
            </h1>
            <p className={styles.roaster}>
              {fill(t.dial.roasterRoast, {
                roaster: c.roaster || t.common.roasterPlaceholder,
                roast: t.roast[c.roast],
              })}
            </p>
          </div>
        </Shared>
        <div className={styles.links}>
          <Link
            href={`/coffee/${c.id}`}
            transitionTypes={FORWARD}
            prefetch
            className={styles.read}
            onNavigate={(e) => {
              const open = () => router.push(`/coffee/${c.id}`, { transitionTypes: FORWARD });
              if (beforeLeaving(open)) e.preventDefault();
            }}
          >
            {t.dial.recipes}
            <ArrowRightIcon />
          </Link>
          {n > 1 && (
            <div className={styles.sort} role="group" aria-label={t.dial.sort}>
              <SortIcon />
              {DIAL_ORDERS.map((o) => (
                <button
                  key={o}
                  type="button"
                  aria-pressed={o === order}
                  className={`${styles.sortOption} t-label-s`}
                  onClick={() => sortBy(o)}
                >
                  {t.dial.orders[o]}
                </button>
              ))}
            </div>
          )}
        </div>
        {(failed || orderFailed) && (
          <p className={styles.error} role="alert">
            {failed ? t.errors.grindNotSaved : t.errors.dialOrderNotSaved}
          </p>
        )}
      </section>

      <div
        className={styles.dialZone}
        // Named inline: CSS Modules would hash the ident. Moves on exit (transitions.css).
        style={{ viewTransitionName: DIAL_NAME }}
        role="group"
        aria-label={t.dial.group}
        onKeyDown={onKeyDown}
        {...zone}
      >
        {/* The answer, at the pointer: my grind for this coffee, set right here, or that it was
            bought ground. */}
        <div className={styles.readout}>
          <span className="t-label-s muted" id="grind-label">
            {t.common.grind}
          </span>
          {grind === null ? (
            <p className={`${styles.preGround} t-display`}>{t.common.preGround}</p>
          ) : (
            <div className={styles.grindRow}>
              <button
                type="button"
                className={styles.grindButton}
                aria-label={t.dial.finer}
                onClick={() => nudge(-1)}
              >
                <MinusIcon />
              </button>
              <output
                className={`${styles.readoutValue} t-figure`}
                data-long={formatGrind(grind).length > 4 || undefined}
                aria-labelledby="grind-label"
                aria-live="polite"
              >
                {formatGrind(grind)}
              </output>
              <button
                type="button"
                className={styles.grindButton}
                aria-label={t.dial.coarser}
                onClick={() => nudge(1)}
              >
                <PlusIcon />
              </button>
            </div>
          )}
          <svg
            width="18"
            height="14"
            viewBox="0 0 18 14"
            className={styles.pointer}
            aria-hidden="true"
          >
            <path d="M0 0h18L9 14z" fill="var(--accent)" />
          </svg>
        </div>

        <div className={styles.prev}>
          <IconButton label={t.dial.previous} onClick={() => select(index - 1)}>
            <ChevronLeftIcon />
          </IconButton>
        </div>
        <div className={styles.next}>
          <IconButton label={t.dial.next} onClick={() => select(index + 1)}>
            <ChevronRightIcon />
          </IconButton>
        </div>

        <div
          // A new order redraws the disc at once (no turn): the coffee stays under the pointer.
          key={order}
          className={styles.dial}
          data-reordered={reordered || undefined}
          data-dragging={dragRotation !== null}
          style={{ transform: `rotate(${rotation}deg)` }}
        >
          {dialTicks
            .filter((tick) => nearPointer(tick.deg, rotation))
            .map((tick) => (
              <div
                key={tick.deg}
                className={styles.tick}
                data-major={tick.major}
                style={{ transform: `rotate(${tick.deg}deg)` }}
              >
                {tick.label !== undefined && (
                  <span className={styles.tickNumber}>{tick.label}</span>
                )}
              </div>
            ))}
          {ordered.map((m, k) =>
            !nearPointer(markerAngle(k), rotation) ? null : (
              <div
                key={m.id}
                className={styles.marker}
                style={{ transform: `rotate(${markerAngle(k)}deg)` }}
              >
                <button
                  type="button"
                  ref={(el) => {
                    markerRefs.current[k] = el;
                  }}
                  data-marker=""
                  aria-label={fill(t.dial.marker, { code: m.shortCode, name: m.name })}
                  aria-pressed={k === index}
                  tabIndex={k === index ? 0 : -1}
                  className={`${styles.markerButton} t-figure`}
                  onClick={() => select(k)}
                >
                  {m.shortCode}
                </button>
              </div>
            ),
          )}
        </div>
        <LiftHint latched={latched} onClick={go} />
      </div>
    </Screen>
  );
}

/**
 * My grind setting for the coffee on the dial, with the − / +. A change shows at once and is
 * saved once the buttons are left alone; leaving the dial saves what is pending right away.
 *
 * The coffee's page reads the stored grind, so its link saves first (`beforeLeaving`).
 */
function useGrind(coffee: DialCoffee, scale: DialScreenProps["scale"]) {
  /** Settings changed here, until the page's own data catches up. */
  const [changed, setChanged] = useState<Record<string, number>>({});
  const [failed, setFailed] = useState(false);
  const pending = useRef(
    new Map<string, { grind: number; timer: ReturnType<typeof setTimeout> }>(),
  );

  const saving = useRef(new Set<Promise<boolean>>());
  const openNext = useRef<(() => void) | null>(null);

  function save(id: string, grind: number) {
    pending.current.delete(id);
    const sent = send(id, grind).finally(() => saving.current.delete(sent));
    saving.current.add(sent);
  }

  async function send(id: string, grind: number): Promise<boolean> {
    const r = await settle(setGrind(id, grind), { error: "noAnswer" as const });
    if (!r.error) return true;
    setFailed(true);
    setChanged((g) => {
      const rest = { ...g };
      delete rest[id]; // back to what is stored
      return rest;
    });
    return false;
  }

  /** False when there is nothing to save; otherwise `open` is called once saved, not if it fails. */
  function beforeLeaving(open: () => void): boolean {
    if (!pending.current.size && !saving.current.size) return false;
    const waiting = openNext.current !== null;
    openNext.current = open;
    if (!waiting) void saveThenOpen();
    return true;
  }

  async function saveThenOpen() {
    const giveUp = Date.now() + SAVE_WAIT;
    let saved = true;
    // Again when − / + were pressed in the meantime.
    while (saved && Date.now() < giveUp && (pending.current.size || saving.current.size)) {
      for (const [id, { grind, timer }] of [...pending.current]) {
        clearTimeout(timer);
        save(id, grind);
      }
      saved = await Promise.race([
        Promise.all(saving.current).then((all) => all.every(Boolean)),
        new Promise<boolean>((done) => setTimeout(done, giveUp - Date.now(), true)),
      ]);
    }
    const open = openNext.current;
    openNext.current = null;
    if (saved) open?.(); // null: left for another page meanwhile
  }

  // Next keeps the dial mounted but hidden when another page opens: save before that.
  useEffect(() => {
    const queue = pending.current;
    return () => {
      openNext.current = null;
      for (const [id, { grind, timer }] of queue) {
        clearTimeout(timer);
        void setGrind(id, grind).catch(() => {});
      }
      queue.clear();
    };
  }, []);

  const grind = changed[coffee.id] ?? coffee.grind;

  function nudge(direction: -1 | 1) {
    if (grind === null) return;
    const value = nudgeGrind(grind, direction, scale);
    if (value === grind) return;
    haptic(4);
    setFailed(false);
    setChanged((g) => ({ ...g, [coffee.id]: value }));
    const id = coffee.id;
    clearTimeout(pending.current.get(id)?.timer);
    pending.current.set(id, { grind: value, timer: setTimeout(() => save(id, value), SAVE_DELAY) });
  }

  return { grind, nudge, failed, beforeLeaving };
}
