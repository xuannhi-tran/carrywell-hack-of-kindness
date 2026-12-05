"use client";

import { ArrowDown } from "lucide-react";
import type { ReactNode } from "react";
import type { Turn } from "@/hooks/useAskStream";
import { useStickyScroll } from "@/hooks/useStickyScroll";
import { TurnView, type TurnActions } from "./TurnView";

export function Thread({
  turns,
  empty,
  readOnly = false,
  protocolCount,
  skeletonDelayMs,
  activeKey,
  actions,
  footer,
  header,
}: {
  turns: Turn[];
  empty?: ReactNode;
  readOnly?: boolean;
  protocolCount: number;
  skeletonDelayMs: number;
  activeKey: string | null;
  actions: TurnActions;
  footer: ReactNode;
  header?: ReactNode;
}) {
  const last = turns.at(-1);
  const { ref, onScroll, pinned, jump } = useStickyScroll<HTMLDivElement>(`${turns.length}:${last?.lastSeq ?? 0}`);
  return (
    <section aria-label={readOnly ? "Past case, read-only" : "Case"} className="relative flex min-h-0 min-w-0 flex-[1_1_420px] flex-col rounded-xl border border-border bg-bg-surface">
      <div ref={ref} onScroll={onScroll} className="flex min-h-0 flex-1 flex-col gap-[18px] overflow-auto p-6">
        {header}
        {turns.length === 0 && empty}
        {turns.map((t, i) => (
          <TurnView key={t.id} turn={t} latest={i === turns.length - 1} readOnly={readOnly} protocolCount={protocolCount}
            skeletonDelayMs={skeletonDelayMs} activeKey={activeKey} actions={actions} />
        ))}
      </div>
      {!pinned && (
        <button type="button" onClick={jump} className="absolute bottom-24 left-1/2 inline-flex min-h-10 -translate-x-1/2 items-center gap-1.5 rounded-full border border-border bg-bg-surface px-4 text-[0.8125rem] font-bold text-brand-strong shadow-paper">
          <ArrowDown className="size-4" aria-hidden /> Jump to latest
        </button>
      )}
      {footer}
    </section>
  );
}
