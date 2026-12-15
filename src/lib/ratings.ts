/**
 * Ratings and popularity of the partitions, and the orders a coffee's partitions can take.
 * Pure: the numbers come from the database (recipe_stats), the orders are worked out here.
 */

/** What the lists know of a recipe: its average (1 to 5, null before any rating), how many
 * rated it, and how many people other than its author brewed it in guided mode. */
export interface RecipeStats {
  rating: number | null;
  ratings: number;
  brews: number;
}

export const NO_STATS: RecipeStats = { rating: null, ratings: 0, brews: 0 };

export const MARKS = [1, 2, 3, 4, 5] as const;

export function isMark(n: unknown): n is (typeof MARKS)[number] {
  return typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 5;
}

/** The orders of a coffee's partitions; "mine" keeps only mine, drafts included. */
export const ORDERS = ["recent", "popular", "rated", "mine"] as const;
export type RecipeOrder = (typeof ORDERS)[number];

export function isRecipeOrder(v: unknown): v is RecipeOrder {
  return typeof v === "string" && (ORDERS as readonly string[]).includes(v);
}

/**
 * The average a "best rated" order goes by: pulled toward the middle of the scale while few
 * have rated (a Bayesian average, as if each recipe started with PRIOR_WEIGHT ratings of
 * PRIOR). One 5 does not outrank twenty ratings averaging 4.6.
 */
const PRIOR = 3;
const PRIOR_WEIGHT = 2;

export function ratingScore(s: RecipeStats): number {
  if (!s.ratings || s.rating === null) return 0;
  return (PRIOR * PRIOR_WEIGHT + s.rating * s.ratings) / (PRIOR_WEIGHT + s.ratings);
}

export interface Listed {
  stats: RecipeStats;
  /** Mine (written by me), drafts included. */
  mine: boolean;
  published: boolean;
  /** When it was published, else written (ISO). */
  date: string;
}

/**
 * A coffee's partitions in the order asked for. Drafts only show among mine. Ties go to the
 * most recent.
 */
export function arrange<T extends Listed>(items: T[], order: RecipeOrder): T[] {
  const recent = (a: T, b: T) => b.date.localeCompare(a.date);
  const shown = items.filter((r) => (order === "mine" ? r.mine : r.published));
  const by: Record<RecipeOrder, (a: T, b: T) => number> = {
    recent,
    mine: recent,
    popular: (a, b) =>
      b.stats.brews - a.stats.brews || ratingScore(b.stats) - ratingScore(a.stats) || recent(a, b),
    // Rated ones first, best first; the others after, most recent first.
    rated: (a, b) =>
      ratingScore(b.stats) - ratingScore(a.stats) ||
      b.stats.ratings - a.stats.ratings ||
      recent(a, b),
  };
  return [...shown].sort(by[order]);
}
