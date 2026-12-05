"use client";

import { useEffect, useState } from "react";

/** True only after `active` has stayed true for `delayMs` (skeletons wait 300 ms, spec §8). */
export function useDelayedFlag(active: boolean, delayMs: number): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!active) {
      setShown(false); // eslint-disable-line react-hooks/set-state-in-effect -- reset when the wait ends
      return;
    }
    const t = setTimeout(() => setShown(true), delayMs);
    return () => clearTimeout(t);
  }, [active, delayMs]);
  return active && shown;
}
