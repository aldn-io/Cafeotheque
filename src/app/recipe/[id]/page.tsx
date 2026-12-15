import type { Metadata } from "next";
import { fill, LANGUAGE_TAG, t } from "@/i18n";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Screen } from "@/components/Screen";
import { getRecipe } from "@/data/repo";
import { formatNum } from "@/lib/format";
import { recipeName } from "@/lib/recipe";
import { Guided } from "./Guided";

export const metadata: Metadata = { title: t.titles.play };

/** A recipe opens straight into guided mode: one step per slot, the cup shows progress. */
export default function RecipePage({ params }: PageProps<"/recipe/[id]">) {
  return (
    <Suspense fallback={<Screen fit="fixed" />}>
      <Recipe params={params} />
    </Suspense>
  );
}

async function Recipe({ params }: { params: PageProps<"/recipe/[id]">["params"] }) {
  const data = await getRecipe((await params).id);
  if (!data) notFound();
  const { recipe: r, coffee, mine, published, myRating } = data;

  return (
    <Guided
      recipeId={r.id}
      coffeeId={r.coffeeId}
      heading={fill(t.play.heading, {
        name: recipeName(r, coffee.name).toLocaleUpperCase(LANGUAGE_TAG),
        num: formatNum(r.num),
      })}
      steps={r.steps}
      mine={mine}
      rating={published && !mine ? { initial: myRating } : undefined}
    />
  );
}
