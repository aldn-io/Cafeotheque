"use client";

import { useState, useTransition } from "react";
import { askForPhotoAccess } from "@/app/access-actions";
import { PillButton } from "@/components/Buttons";
import { t, type ErrorKey } from "@/i18n";
import { settle } from "@/lib/capture/settle";
import styles from "./capture.module.css";

/** Where the photo button would be, for someone photos are not read for (lib/capture/access.ts). */
export function AskForAccess({ variant }: { variant: "accent" | "outline" }) {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [asking, startAsking] = useTransition();

  function ask() {
    startAsking(async () => {
      const r = await settle(askForPhotoAccess(), { error: "noAnswer" as const });
      setError(r.error ?? null);
      setSent(!r.error);
    });
  }

  if (sent) {
    return (
      <p role="status" className={styles.accessNote}>
        {t.access.sent}
      </p>
    );
  }
  return (
    <>
      <PillButton variant={variant} onClick={ask} disabled={asking}>
        {asking ? t.access.asking : t.access.ask}
      </PillButton>
      <p className={styles.accessNote} role={error ? "alert" : undefined}>
        {error ? t.errors[error] : t.access.lead}
      </p>
    </>
  );
}
