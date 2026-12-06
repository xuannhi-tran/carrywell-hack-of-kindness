"use client";

import { ArrowDown } from "lucide-react";
import type { ReactNode } from "react";
import type { Turn } from "@/hooks/useAskStream";
import { useStickyScroll } from "@/hooks/useStickyScroll";
import { TurnView, type TurnActions } from "./TurnView";

/** Reading width of the answer column, like a chat app: wide enough for tables, short enough to scan. */
const COLUMN = "mx-auto w-full max-w-[760px]";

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
  protocolCount: number | null;
  skeletonDelayMs: number;
  activeKey: string | null;
  actions: TurnActions;
  footer: ReactNode;
  header?: ReactNode;
}) {
  const last = turns.at(-1);
  const { ref, onScroll, pinned, jump } = useStickyScroll<HTMLDivElement>(`${turns.length}:${last?.lastSeq ?? 0}`);
  // No card: the case sits straight on the app background, like a chat app; only the composer is lifted.
  // Empty: the heading and composer sit together in the middle. The tree stays the same in both
  // states so the composer keeps focus when the first question is sent.
  const centred = turns.length === 0 && !header;
  return (
    <section
      aria-label={readOnly ? "Past case, read-only" : "Case"}
      className={`relative flex min-h-0 min-w-0 flex-1 flex-col ${centred ? "justify-center" : ""}`}
    >
      <div ref={ref} onScroll={onScroll} className={`min-h-0 overflow-auto ${centred ? "flex-none" : "flex-1"}`}>
        <div className={`${COLUMN} flex flex-col gap-10 px-6 ${centred ? "items-center pb-8 text-center" : "pt-4 pb-8"}`}>
          {header}
          {turns.length === 0 && empty}
          {turns.map((t, i) => (
            <TurnView key={t.id} turn={t} latest={i === turns.length - 1} readOnly={readOnly} protocolCount={protocolCount}
              skeletonDelayMs={skeletonDelayMs} activeKey={activeKey} actions={actions} />
          ))}
        </div>
      </div>
      {!pinned && (
        <button type="button" onClick={jump} className="absolute bottom-28 left-1/2 z-10 inline-flex min-h-10 -translate-x-1/2 items-center gap-2 rounded-full border border-border bg-bg-surface px-4 text-[0.8125rem] font-bold text-brand-strong shadow-paper">
          <ArrowDown className="size-4" aria-hidden /> Jump to latest
        </button>
      )}
      {/* Answers slide under the composer instead of being cut off at its edge. */}
      {!centred && <div aria-hidden data-composer-fade className="pointer-events-none relative z-[1] -mt-8 h-8 bg-gradient-to-b from-transparent to-bg-app" />}
      <div className={`px-6 ${centred ? "" : "pt-2"}`}>
        <div className={COLUMN}>{footer}</div>
      </div>
    </section>
  );
}
