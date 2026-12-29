import type { Metadata } from "next";
import { Suspense } from "react";
import { BackLink, PillButton } from "@/components/Buttons";
import { WarmCup } from "@/components/cup/WarmCup";
import { ArrowLeftIcon, PencilIcon } from "@/components/icons";
import { Screen } from "@/components/Screen";
import { getRecipes } from "@/data/repo";
import { fill, t } from "@/i18n";
import { requireProfile } from "@/lib/auth";
import { FORWARD } from "@/lib/transitions";
import { RecipeBoard } from "./RecipeBoard";
import styles from "./recipes.module.css";

export const metadata: Metadata = { title: t.titles.recipes };

/**
 * The recipes (not in the mockup): everyone's published ones and mine, for any coffee. Opened from
 * the counter.
 */
export default function RecipesPage() {
  return (
    <Suspense fallback={<Screen />}>
      <Recipes />
    </Suspense>
  );
}

async function Recipes() {
  await requireProfile();
  const recipes = await getRecipes();

  return (
    <Screen>
      <div className={styles.top}>
        <BackLink href="/profile" icon={<ArrowLeftIcon />}>
          {t.recipes.back}
        </BackLink>
        <span className="t-label muted">{fill(t.recipes.count, { n: recipes.length })}</span>
      </div>
      <header className={styles.header}>
        <p className="t-label muted">{t.recipes.kicker}</p>
        <h1 className={`${styles.title} t-display`}>{t.recipes.heading}</h1>
      </header>

      {recipes.length === 0 ? (
        <p className={styles.empty}>{t.recipes.empty}</p>
      ) : (
        <RecipeBoard recipes={recipes} />
      )}

      <div className={styles.actions}>
        <PillButton
          variant="ink"
          href="/recipes/write"
          transitionTypes={FORWARD}
          prefetch
          icon={<PencilIcon />}
        >
          {t.recipes.write}
        </PillButton>
      </div>
      <WarmCup />
    </Screen>
  );
}
