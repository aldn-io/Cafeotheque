import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink, PillButton } from "@/components/Buttons";
import { ArrowLeftIcon, PencilIcon } from "@/components/icons";
import { WarmCup } from "@/components/cup/WarmCup";
import { Screen } from "@/components/Screen";
import { Shared } from "@/components/Transitions";
import { getCoffeeRecipes } from "@/data/repo";
import { fill, LANGUAGE_TAG, t } from "@/i18n";
import { requireProfile } from "@/lib/auth";
import { fitVar } from "@/lib/fit";
import { formatGrind, formatNum } from "@/lib/format";
import { FORWARD, shared } from "@/lib/transitions";
import { RecipeBoard } from "./RecipeBoard";
import { RemoveCoffee } from "./RemoveCoffee";
import styles from "./coffee.module.css";

export const metadata: Metadata = { title: t.titles.coffee };

/**
 * A coffee's recipes (not in the mockup): the dial only says which grind for which coffee; the
 * recipes, mine and other people's, are extra content and live here.
 */
export default function CoffeePage({ params }: PageProps<"/coffee/[id]">) {
  return (
    <Suspense fallback={<Screen />}>
      <CoffeeRecipes params={params} />
    </Suspense>
  );
}

async function CoffeeRecipes({ params }: { params: PageProps<"/coffee/[id]">["params"] }) {
  await requireProfile();
  const data = await getCoffeeRecipes((await params).id);
  if (!data) notFound();
  const { coffee, entry, recipes } = data;

  return (
    <Screen>
      {/* The dial's top row and coffee block, at the same heights: from the dial, they hold still
          and only what differs changes (the brand becomes the way back, the dial goes). */}
      <Shared name={shared.masthead} hold>
        <div className={styles.top}>
          <BackLink href="/" icon={<ArrowLeftIcon />}>
            {t.coffee.back}
          </BackLink>
          {entry && (
            <span className="t-label muted">
              {entry.grind === null
                ? t.common.preGroundLabel
                : fill(t.coffee.grind, { grind: formatGrind(entry.grind) })}
            </span>
          )}
        </div>
      </Shared>

      <header className={styles.info}>
        <Shared name={shared.coffee(coffee.id)} hold>
          <div>
            <p className="t-label muted">
              {entry
                ? fill(t.common.originNumber, {
                    country: coffee.country.toLocaleUpperCase(LANGUAGE_TAG),
                    num: formatNum(entry.num),
                  })
                : coffee.country.toLocaleUpperCase(LANGUAGE_TAG)}
            </p>
            <h1 className={`${styles.region} t-display`} style={fitVar(coffee.region)}>
              {coffee.region}
            </h1>
            <p className={styles.roaster}>
              {fill(t.dial.roasterRoast, {
                roaster: coffee.roaster || t.common.roasterPlaceholder,
                roast: t.roast[coffee.roast],
              })}
            </p>
          </div>
        </Shared>
      </header>
      {/* Where the dial's « Les partitions » link was. */}
      <p className={`${styles.kicker} t-label muted`}>{t.coffee.kicker}</p>

      {recipes.length === 0 ? (
        <p className={styles.empty}>{t.coffee.empty}</p>
      ) : (
        <RecipeBoard region={coffee.region} recipes={recipes} />
      )}

      {entry && (
        <div className={styles.remove}>
          <RemoveCoffee coffeeId={coffee.id} region={coffee.region} />
        </div>
      )}

      <div className={styles.actions}>
        <PillButton
          variant="ink"
          href={`/coffee/${coffee.id}/write`}
          transitionTypes={FORWARD}
          prefetch
          icon={<PencilIcon />}
        >
          {t.coffee.write}
        </PillButton>
      </div>
      <WarmCup />
    </Screen>
  );
}
