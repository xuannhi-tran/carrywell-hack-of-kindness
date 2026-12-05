"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import type { SourceRef } from "./types";

// PDF.js needs the browser: load the page renderer on the client only.
const PdfPage = dynamic(() => import("./PdfPage"), {
  ssr: false,
  loading: () => <div className="skeleton h-[800px] w-full max-w-[620px]" aria-hidden />,
});

/** The protocol page beside the answer, scrolled to the highlighted quote. */
export function SourceViewer({ source }: { source: SourceRef | null }) {
  const [pages, setPages] = useState<{ versionId: string; count: number } | null>(null);
  const count = source && pages?.versionId === source.versionId ? pages.count : null;

  return (
    <section aria-label="Source protocol" className="flex min-h-0 min-w-0 flex-[1.25_1_520px] flex-col overflow-hidden rounded-xl border border-border bg-bg-viewer">
      <div className="flex flex-wrap items-center gap-2.5 border-b border-border bg-bg-surface px-4 py-3">
        {source ? (
          <>
            <span className="font-bold">{source.title}</span>
            {source.replaced ? (
              <span className="rounded-full bg-high-alert-bg px-2.5 py-0.5 text-[0.75rem] font-bold text-high-alert-text">{`Replaced: v${source.version}`}</span>
            ) : (
              <span className="rounded-full bg-status-current-bg px-2.5 py-0.5 text-[0.75rem] font-bold text-status-current-text">{`Current v${source.version}`}</span>
            )}
            {source.derived && <span className="text-[0.75rem] text-text-muted">From a flowchart: check the diagram</span>}
            <span className="ml-auto text-[0.8125rem] text-text-muted">{count ? `Page ${source.page} of ${count}` : `Page ${source.page}`}</span>
          </>
        ) : (
          <span className="text-text-muted">The source page appears here beside each answer.</span>
        )}
      </div>
      <div className="flex min-h-0 flex-1 items-start justify-center overflow-auto p-6">
        {source && (
          <PdfPage
            key={source.versionId}
            versionId={source.versionId}
            page={source.page}
            quote={source.quote}
            onPageCount={(n) => setPages({ versionId: source.versionId, count: n })}
          />
        )}
      </div>
    </section>
  );
}
