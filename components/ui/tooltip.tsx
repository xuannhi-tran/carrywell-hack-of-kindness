"use client";

import { Tooltip } from "radix-ui";
import type { ReactElement } from "react";

/** A short label for an icon button, shown on hover (after 300 ms) and on keyboard focus. */
export function Tip({ label, side = "right", children }: { label: string; side?: "top" | "right" | "bottom" | "left"; children: ReactElement }) {
  return (
    <Tooltip.Provider delayDuration={300}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            side={side}
            sideOffset={8}
            className="z-50 rounded-md bg-text px-2 py-1 text-[0.8125rem] text-bg-app shadow-paper animate-in fade-in"
          >
            {label}
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
