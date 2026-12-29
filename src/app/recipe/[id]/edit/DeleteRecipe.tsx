"use client";

import { useActionState } from "react";
import { Confirm } from "@/components/Confirm";
import { t } from "@/i18n";
import { directed } from "@/lib/directed";
import { BACK } from "@/lib/transitions";
import { deleteRecipe, type DeleteState } from "./actions";

/** « Supprimer la partition »: one of mine, asked first; done, the recipes slide back in. */
export function DeleteRecipe({ recipeId }: { recipeId: string }) {
  const [state, remove, removing] = useActionState(
    (prev: DeleteState, form: FormData) => directed(BACK, () => deleteRecipe(prev, form), prev),
    {},
  );
  return (
    <Confirm
      label={t.edit.delete}
      question={t.edit.deleteAsk}
      confirm={t.edit.deleteConfirm}
      action={remove}
      pending={removing}
      error={state.error && t.errors[state.error]}
    >
      <input type="hidden" name="recipe" value={recipeId} />
    </Confirm>
  );
}
