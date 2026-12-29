"use client";

import { startTransition, useOptimistic, useState } from "react";
import { Marks } from "@/components/Rating";
import { t, type ErrorKey } from "@/i18n";
import { settle } from "@/lib/capture/settle";
import { rateCoffee } from "./actions";
import styles from "./coffee.module.css";

/** My stars for the coffee: filled at once, kept behind it. */
export function CoffeeStars({ coffeeId, stars }: { coffeeId: string; stars: number | null }) {
  const [shown, setShown] = useOptimistic(stars);
  const [error, setError] = useState<ErrorKey>();

  const rate = (n: number) =>
    startTransition(async () => {
      setShown(n);
      const result = await settle(rateCoffee(coffeeId, n), { error: "starsNotSaved" as const });
      startTransition(() => setError(result.error));
    });

  return (
    <div className={styles.stars}>
      <Marks
        legend={shown === null ? t.journal.rate : t.journal.stars}
        value={shown}
        onChange={rate}
      />
      {error && (
        <p className={styles.error} role="alert">
          {t.errors[error]}
        </p>
      )}
    </div>
  );
}
