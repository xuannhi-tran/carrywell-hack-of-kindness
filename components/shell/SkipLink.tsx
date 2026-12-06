"use client";

import type { MouseEvent } from "react";

/** The first stop for keyboard users: jumps past the top bar and cases menu to the question box. */
export function SkipLink() {
  const skip = (e: MouseEvent<HTMLAnchorElement>) => {
    // A past case has no question box: land on the case itself instead.
    const target = document.getElementById("cw-question") ?? document.querySelector<HTMLElement>("main section");
    if (!target) return;
    e.preventDefault();
    if (!target.hasAttribute("tabindex") && target.tagName === "SECTION") target.setAttribute("tabindex", "-1");
    target.focus();
  };
  return (
    <a
      href="#cw-question"
      onClick={skip}
      className="sr-only rounded-md bg-bg-surface px-4 py-2 font-bold text-brand-strong shadow-paper focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50"
    >
      Skip to question box
    </a>
  );
}
