"use client";

import { ArrowUp, Square } from "lucide-react";
import { forwardRef, useState, type FormEvent } from "react";
import { COPY } from "@/lib/copy";

export const Composer = forwardRef<HTMLInputElement, {
  hasTurns: boolean;
  busy: boolean;
  initialValue?: string;
  maxChars: number;
  onSend: (q: string) => void;
  onStop: () => void;
}>(function Composer({ hasTurns, busy, initialValue = "", maxChars, onSend, onStop }, ref) {
  const [value, setValue] = useState(initialValue);
  function submit(e: FormEvent) {
    e.preventDefault();
    const q = value.trim();
    if (!q || busy) return;
    onSend(q);
    setValue("");
  }
  return (
    <form onSubmit={submit} className="flex items-center gap-2.5 border-t border-border px-6 py-4">
      <label htmlFor="cw-question" className="sr-only">Question</label>
      <input
        ref={ref}
        id="cw-question"
        value={value}
        maxLength={maxChars}
        onChange={(e) => setValue(e.target.value)}
        readOnly={busy}
        placeholder={busy ? COPY.placeholderBusy : hasTurns ? COPY.placeholderFollow : COPY.placeholderFirst}
        className="min-h-[46px] flex-1 rounded-md border-[1.5px] border-border bg-bg-subtle px-3.5 text-text placeholder:text-text-muted"
        autoComplete="off"
      />
      {busy ? (
        <button type="button" onClick={onStop} className="inline-flex min-h-[46px] items-center gap-2 rounded-md border-[1.5px] border-border-strong bg-bg-surface px-4 font-bold text-brand-strong">
          <Square className="size-4" aria-hidden /> Stop
        </button>
      ) : (
        <button type="submit" aria-label="Send question" className="inline-flex size-[46px] items-center justify-center rounded-md bg-brand text-on-brand disabled:opacity-60" disabled={!value.trim()}>
          <ArrowUp className="size-5" aria-hidden />
        </button>
      )}
    </form>
  );
});
