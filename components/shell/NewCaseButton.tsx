"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";

export const NEW_CASE_EVENT = "cw:new-case";

/** Clears the current case so nothing from one patient shapes the next answer. */
export function NewCaseButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        window.dispatchEvent(new Event(NEW_CASE_EVENT));
        router.push("/");
      }}
      className="inline-flex min-h-10 items-center gap-2 rounded-full bg-brand px-4 text-[0.875rem] font-bold text-on-brand transition-colors hover:bg-brand-strong"
    >
      <Plus className="size-[18px]" strokeWidth={2.2} aria-hidden />
      New case
    </button>
  );
}
