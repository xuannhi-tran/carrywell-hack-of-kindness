"use client";

import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { DropdownMenu } from "radix-ui";
import { useSyncExternalStore } from "react";

const OPTIONS = [
  { value: "system", label: "System", Icon: Monitor },
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
] as const;

const subscribe = () => () => {};

/** One icon button for System / Light / Dark. The choice is stored by next-themes and applied before first paint. */
export function ThemeSwitch() {
  const { theme, setTheme } = useTheme();
  // The stored theme is only known in the browser; render it after hydration.
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const current = OPTIONS.find((o) => o.value === (mounted ? (theme ?? "system") : "system")) ?? OPTIONS[0];

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={`Colour theme: ${current.label}`}
        className="inline-flex size-9 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-hover hover:text-text data-[state=open]:bg-hover"
      >
        <current.Icon className="size-[18px]" aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-50 min-w-40 rounded-md border border-border bg-bg-surface p-1 text-[0.875rem] text-text shadow-paper animate-in fade-in"
        >
          <DropdownMenu.RadioGroup value={current.value} onValueChange={setTheme}>
            {OPTIONS.map((o) => (
              <DropdownMenu.RadioItem
                key={o.value}
                value={o.value}
                className="flex min-h-9 cursor-pointer items-center gap-2 rounded-sm px-2 outline-none data-highlighted:bg-hover"
              >
                <o.Icon className="size-4 text-text-muted" aria-hidden />
                <span className="flex-1">{o.label}</span>
                <DropdownMenu.ItemIndicator>
                  <Check className="size-4 text-brand-strong" aria-hidden />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
