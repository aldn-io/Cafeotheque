"use client";

import Link from "next/link";
import { useState } from "react";
import { Tag } from "@/components/Bits";
import { SortIcon } from "@/components/icons";
import { RatingLine } from "@/components/Rating";
import type { ListedRecipe } from "@/data/repo";
import { fill, LANGUAGE_TAG, t } from "@/i18n";
import { formatGrind, formatNum } from "@/lib/format";
import { arrange, ORDERS, type RecipeOrder } from "@/lib/ratings";
import { recipeName, ticketMeta } from "@/lib/recipe";
import { FORWARD } from "@/lib/transitions";
import styles from "./coffee.module.css";

/**
 * A coffee's recipes in one list, in the order asked for: most recent, most brewed, best rated,
 * or only mine (drafts included).
 */
export function RecipeBoard({
  coffeeName,
  recipes,
}: {
  coffeeName: string;
  recipes: ListedRecipe[];
}) {
  // Only private ones of mine: the other orders would show nothing.
  const [order, setOrder] = useState<RecipeOrder>(() =>
    recipes.some((r) => r.published) ? "recent" : "mine",
  );
  const shown = arrange(recipes, order);

  return (
    <section className={styles.section} aria-label={t.coffee.list}>
      <div className={styles.sort} role="group" aria-label={t.coffee.sort}>
        <SortIcon />
        {ORDERS.map((o) => (
          <button
            key={o}
            type="button"
            aria-pressed={o === order}
            className={`${styles.sortOption} t-label-s`}
            onClick={() => setOrder(o)}
          >
            {t.coffee.orders[o]}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className={styles.none}>{t.coffee.noneMine}</p>
      ) : (
        <ol className={styles.list}>
          {shown.map(({ recipe: r, stats, mine, published }) => (
            <li key={r.id}>
              <Link
                href={`/recipe/${r.id}`}
                transitionTypes={FORWARD}
                prefetch
                className={styles.row}
              >
                <span className="t-label-xs muted">
                  {[
                    fill(t.recipe.number, { num: formatNum(r.num) }),
                    !mine &&
                      fill(t.common.by, { author: r.author.toLocaleUpperCase(LANGUAGE_TAG) }),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                <span className={`${styles.name} t-display`}>{recipeName(r, coffeeName)}</span>
                <span className={styles.meta}>
                  {[
                    ticketMeta(r),
                    r.grind === null
                      ? t.common.preGroundLabel
                      : `${t.common.grind} ${formatGrind(r.grind)}`,
                  ].join(" · ")}
                  {!published && <Tag>{t.common.private}</Tag>}
                </span>
                <RatingLine stats={stats} />
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
