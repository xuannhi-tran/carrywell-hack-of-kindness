"use client";

import type { SourceRef } from "./types";

/** The protocol page beside the answer. Task 24 renders the PDF page with the quote highlighted. */
export function SourceViewer({ source }: { source: SourceRef | null }) {
  return (
    <section aria-label="Source protocol" className="flex min-h-0 min-w-0 flex-[1.25_1_520px] flex-col overflow-hidden rounded-xl border border-border bg-bg-viewer">
      <div className="flex flex-wrap items-center gap-2.5 border-b border-border bg-bg-surface px-4 py-3">
        {source ? (
          <>
            <span className="font-bold">{source.title}</span>
            <span className="rounded-full bg-status-current-bg px-2.5 py-0.5 text-[0.75rem] font-bold text-status-current-text">{`v${source.version}`}</span>
            <span className="ml-auto text-[0.8125rem] text-text-muted">{`Page ${source.page}`}</span>
          </>
        ) : (
          <span className="text-text-muted">The source page appears here beside each answer.</span>
        )}
      </div>
      <div className="flex flex-1 items-start justify-center overflow-auto p-6" />
    </section>
  );
}
