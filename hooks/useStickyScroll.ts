"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const NEAR_BOTTOM_PX = 80;

/** Follows new content unless the person has scrolled up; then offers "Jump to latest". */
export function useStickyScroll<T extends HTMLElement>(dep: unknown) {
  const ref = useRef<T | null>(null);
  const [pinned, setPinned] = useState(true);

  const onScroll = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setPinned(el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX);
  }, []);

  const jump = useCallback(() => {
    const el = ref.current;
    if (el) el.scrollTo({ top: el.scrollHeight });
    setPinned(true);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (el && pinned) el.scrollTop = el.scrollHeight;
  }, [dep, pinned]);

  return { ref, onScroll, pinned, jump };
}
