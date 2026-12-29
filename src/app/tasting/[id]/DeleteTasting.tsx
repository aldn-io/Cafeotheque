"use client";

import { useActionState } from "react";
import { Confirm } from "@/components/Confirm";
import { t } from "@/i18n";
import { directed } from "@/lib/directed";
import { COVER_OUT } from "@/lib/transitions";
import { deleteTasting, type DeleteState } from "./actions";

/** « Effacer cette tasse »: asked first; done, the screen goes back down to the journal. */
export function DeleteTasting({ id }: { id: string }) {
  const [state, remove, removing] = useActionState(
    (prev: DeleteState, form: FormData) =>
      directed(COVER_OUT, () => deleteTasting(prev, form), prev),
    {},
  );
  return (
    <Confirm
      label={t.advice.delete}
      question={t.advice.deleteAsk}
      confirm={t.advice.deleteConfirm}
      action={remove}
      pending={removing}
      error={state.error && t.errors[state.error]}
    >
      <input type="hidden" name="tasting" value={id} />
    </Confirm>
  );
}
