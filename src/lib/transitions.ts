/**
 * Screen transitions: one place for transition types and shared-element names.
 * Choreography per link: PLAN.md §4b. Screens leaving and arriving: lib/choreography.ts; shared
 * blocks and layering: src/styles/transitions.css.
 *
 * Usage:
 *   <Link href="/profile" transitionTypes={FORWARD}>…</Link>
 *   <Shared name={shared.coffee(id)}>…</Shared>
 */

/** Transition types, passed to <Link transitionTypes>. Forward = deeper, back = return. */
export const NAV = {
  forward: "nav-forward",
  back: "nav-back",
  /** Into or out of an ink screen, which covers the page (the page underneath holds still). */
  cover: "cover",
  /** Between the dial and a coffee's journal: the top holds still and the dial sinks or rises. On
   * any other trip, the dial moves with its screen, in one piece. */
  sink: "dial-sinks",
} as const;

export const FORWARD = [NAV.forward];
export const BACK = [NAV.back];
/** To an ink screen (the equipment card, a cup's advice), and back from it. */
export const COVER_IN = [NAV.forward, NAV.cover];
export const COVER_OUT = [NAV.back, NAV.cover];

/** From the dial to a coffee's journal, and back. */
export const SINK = [NAV.forward, NAV.sink];
export const RISE = [NAV.back, NAV.sink];

/** Untyped enter: content revealed after the navigation, or a navigation the server started. */
export const REVEAL = "reveal";

/**
 * Enter/exit maps for a page wrapper: slide by direction. Without a direction, the arriving
 * screen rises into place (`reveal`) and the leaving one goes with the page underneath.
 */
export const pageSlide = {
  enter: { [NAV.forward]: NAV.forward, [NAV.back]: NAV.back, default: REVEAL },
  exit: { [NAV.forward]: NAV.forward, [NAV.back]: NAV.back, default: "none" },
};

/**
 * The same for an ink screen: whichever the direction, it comes up over the page and goes back
 * down. A paper screen and an ink one cross-fading would pass through grey.
 */
export const pageCover = {
  enter: { [NAV.forward]: NAV.cover, [NAV.back]: NAV.cover, default: REVEAL },
  exit: { [NAV.forward]: NAV.cover, [NAV.back]: NAV.cover, default: "none" },
};

/** Set in transitions.css, for the trips of type `sink` only. */
export const DIAL_NAME = "dial";

/** Shared-element names. A name must be unique on a page, so per-item names carry the id. */
export const shared = {
  /** Country, name and roaster: held in place from the dial to the coffee's journal. */
  coffee: (coffeeId: string) => `coffee-${coffeeId}`,
  /** The top row (brand and avatar / back link and grind): held in place on the same trip. */
  masthead: "masthead",
  /** Empty shelf slot ⇄ equipment card viewfinder. */
  shelfSlot: "shelf-slot",
} as const;
