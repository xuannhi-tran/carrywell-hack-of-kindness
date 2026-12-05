"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";

export const NEW_CASE_EVENT = "cw:new-case";

const STYLES = {
  // Under "Your cases": a full-width row, the first thing in the menu.
  menu: "flex min-h-11 w-full items-center gap-2 rounded-full bg-brand px-4 text-[0.875rem] font-bold text-on-brand transition-colors hover:bg-brand-strong",
  // Folded rail: the same action as an icon.
  rail: "inline-flex size-11 items-center justify-center rounded-full bg-brand text-on-brand transition-colors hover:bg-brand-strong",
} as const;

/** Clears the current case so nothing from one patient shapes the next answer. */
export function NewCaseButton({ variant = "menu" }: { variant?: keyof typeof STYLES }) {
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label={variant === "rail" ? "New case" : undefined}
      title={variant === "rail" ? "New case" : undefined}
      onClick={() => {
        window.dispatchEvent(new Event(NEW_CASE_EVENT));
        router.push("/");
      }}
      className={STYLES[variant]}
    >
      <Plus className="size-[18px]" strokeWidth={2.2} aria-hidden />
      {variant === "menu" && "New case"}
    </button>
  );
}
