"use client";

import { ArrowUp, Square } from "lucide-react";
import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { COPY } from "@/lib/copy";

/** Grows with the question up to this height, then scrolls. */
const MAX_HEIGHT = 200;

export const Composer = forwardRef<HTMLTextAreaElement, {
  hasTurns: boolean;
  busy: boolean;
  initialValue?: string;
  maxChars: number;
  onSend: (q: string) => void;
  onStop: () => void;
}>(function Composer({ hasTurns, busy, initialValue = "", maxChars, onSend, onStop }, ref) {
  const [value, setValue] = useState(initialValue);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(ref, () => boxRef.current as HTMLTextAreaElement);

  // Clinical questions run long (age, weight, context): fit the box to the text.
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`;
  }, [value]);

  function send() {
    const q = value.trim();
    if (!q || busy) return;
    onSend(q);
    setValue("");
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    send();
  }
  // Enter sends, Shift+Enter adds a line. Never send mid-composition (Vietnamese, CJK input methods).
  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    send();
  }

  return (
    <form
      onSubmit={submit}
      data-composer
      className={`flex w-full items-end gap-2 rounded-2xl border border-border bg-bg-surface py-2 pr-2 pl-4 text-left shadow-composer transition-colors focus-within:border-text-muted ${
        hasTurns ? "" : "min-h-16"
      }`}
    >
      <label htmlFor="cw-question" className="sr-only">Question</label>
      <textarea
        ref={boxRef}
        id="cw-question"
        rows={1}
        value={value}
        maxLength={maxChars}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={onKeyDown}
        readOnly={busy}
        placeholder={busy ? COPY.placeholderBusy : hasTurns ? COPY.placeholderFollow : COPY.placeholderFirst}
        className="block min-h-11 flex-1 resize-none bg-transparent py-2.5 leading-6 text-text placeholder:text-text-muted"
        autoComplete="off"
      />
      {busy ? (
        <button type="button" onClick={onStop} className="inline-flex min-h-11 flex-none items-center gap-2 rounded-full border-[1.5px] border-border-strong bg-bg-surface px-4 font-bold text-brand-strong transition-colors hover:bg-hover">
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
