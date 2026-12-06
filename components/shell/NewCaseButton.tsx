"use client";

import { SquarePen } from "lucide-react";
import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";

export const NEW_CASE_EVENT = "cw:new-case";

/** Clears the current case so nothing from one patient shapes the next answer. */
export function useNewCase(): () => void {
  const router = useRouter();
  return () => {
    window.dispatchEvent(new Event(NEW_CASE_EVENT));
    router.push("/");
  };
}

const styles = {
  /** The top bar's one accent. */
  bar: "inline-flex min-h-10 items-center gap-2 rounded-full bg-brand px-4 text-[0.875rem] font-bold text-on-brand transition-colors hover:bg-brand-strong",
  /** Icon only, in the folded rail (as in Gemini); same quiet style as the rail's other buttons. */
  rail: "inline-flex size-11 items-center justify-center rounded-md text-brand-strong transition-colors hover:bg-hover",
  /** A full-width row at the top of the open cases menu. */
  menu: "flex min-h-11 w-full items-center gap-2.5 rounded-md px-2 text-[0.875rem] font-bold text-brand-strong transition-colors hover:bg-hover",
} as const;

/** Extra props (and ref) pass through, so a tooltip can wrap the rail variant. */
export function NewCaseButton({ variant = "bar", onClick, ...rest }: { variant?: keyof typeof styles } & Omit<ComponentProps<"button">, "type">) {
  const newCase = useNewCase();
  return (
    <button
      {...rest}
      type="button"
      onClick={(e) => {
        onClick?.(e);
        newCase();
      }}
      aria-label={variant === "rail" ? "New case" : undefined}
      className={styles[variant]}
    >
      <SquarePen className="size-[18px]" strokeWidth={2} aria-hidden />
      {variant !== "rail" && "New case"}
    </button>
  );
}
