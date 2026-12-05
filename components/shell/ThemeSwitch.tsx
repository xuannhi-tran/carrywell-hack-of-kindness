"use client";

import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

const OPTIONS = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
] as const;

const subscribe = () => () => {};

/** System / Light / Dark. The choice is stored by next-themes and applied before first paint. */
export function ThemeSwitch() {
  const { theme, setTheme } = useTheme();
  // The stored theme is only known in the browser; render it after hydration.
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const current = mounted ? (theme ?? "system") : undefined;

  return (
    <div role="group" aria-label="Colour theme" className="inline-flex gap-0.5 rounded-lg bg-white/15 p-[3px]">
      {OPTIONS.map((o) => {
        const on = current === o.value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => setTheme(o.value)}
            className={`min-h-10 rounded-md px-3 text-[0.8125rem] ${on ? "bg-white font-bold text-bar-ink" : "text-white hover:bg-white/10"}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
