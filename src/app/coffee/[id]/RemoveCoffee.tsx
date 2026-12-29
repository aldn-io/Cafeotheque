"use client";

import { useActionState } from "react";
import { Confirm } from "@/components/Confirm";
import { fill, t } from "@/i18n";
import { directed } from "@/lib/directed";
import { BACK } from "@/lib/transitions";
import { removeCoffee, type RemoveState } from "./actions";

/** « Retirer de mon cadran »: asked first; done, the dial slides back in without it. */
export function RemoveCoffee({ coffeeId, coffeeName }: { coffeeId: string; coffeeName: string }) {
  const [state, remove, removing] = useActionState(
    (prev: RemoveState, form: FormData) => directed(BACK, () => removeCoffee(prev, form), prev),
    {},
  );
  return (
    <Confirm
      label={t.journal.remove}
      question={fill(t.journal.removeAsk, { coffee: coffeeName })}
      confirm={t.journal.removeConfirm}
      action={remove}
      pending={removing}
      error={state.error && t.errors[state.error]}
    >
      <input type="hidden" name="coffee" value={coffeeId} />
    </Confirm>
  );
}
