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
    <form
      onSubmit={submit}
      data-composer
      className={`flex w-full items-center gap-2 rounded-2xl border border-border bg-bg-surface py-2 pr-2 pl-4 text-left shadow-composer transition-colors focus-within:border-text-muted ${
        hasTurns ? "" : "min-h-16"
      }`}
    >
      <label htmlFor="cw-question" className="sr-only">Question</label>
      <input
        ref={ref}
        id="cw-question"
        value={value}
        maxLength={maxChars}
        onChange={(e) => setValue(e.target.value)}
        readOnly={busy}
        placeholder={busy ? COPY.placeholderBusy : hasTurns ? COPY.placeholderFollow : COPY.placeholderFirst}
        className="min-h-11 flex-1 bg-transparent text-text placeholder:text-text-muted"
        autoComplete="off"
      />
      {busy ? (
        <button type="button" onClick={onStop} className="inline-flex min-h-11 items-center gap-2 rounded-full border-[1.5px] border-border-strong bg-bg-surface px-4 font-bold text-brand-strong transition-colors hover:bg-hover">
          <Square className="size-4" aria-hidden /> Stop
        </button>
      ) : (
        <button type="submit" aria-label="Send question" className="inline-flex size-11 flex-none items-center justify-center rounded-full bg-brand text-on-brand transition-colors hover:bg-brand-strong disabled:bg-brand disabled:opacity-40" disabled={!value.trim()}>
          <ArrowUp className="size-5" aria-hidden />
        </button>
      )}
    </form>
  );
});
