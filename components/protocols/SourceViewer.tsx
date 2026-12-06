"use client";

import { ChevronLeft, ChevronRight, ExternalLink, PanelRightClose } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import type { SourceRef } from "./types";

// PDF.js needs the browser: load the page renderer on the client only.
const PdfPage = dynamic(() => import("./PdfPage"), {
  ssr: false,
  loading: () => <div className="skeleton h-[800px] w-full max-w-[620px]" aria-hidden />,
});

const iconButton =
  "inline-flex size-10 flex-none items-center justify-center rounded-md text-text-muted transition-colors hover:bg-hover hover:text-brand-strong";

/** The protocol page beside the answer, scrolled to the highlighted quote. */
export interface SourceNav {
  /** 0-based position of the open page among the answer's sources. */
  index: number;
  total: number;
  go: (index: number) => void;
}

export function SourceViewer({ source, nav, onHide }: { source: SourceRef | null; nav?: SourceNav; onHide?: () => void }) {
  const [pages, setPages] = useState<{ versionId: string; count: number } | null>(null);
  const count = source && pages?.versionId === source.versionId ? pages.count : null;

  return (
    <section aria-label="Source protocol" className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-bg-surface">
      <header className="flex items-start gap-2 px-4 pt-4 pb-3">
        {onHide && (
          <button type="button" onClick={onHide} aria-label="Hide source" title="Hide source (Esc)" className={iconButton}>
            <PanelRightClose className="size-5" aria-hidden />
          </button>
        )}
        {source && (
          <>
            <div className="flex min-w-0 flex-1 flex-col gap-1 pt-2">
              <span className="truncate font-bold" title={source.title}>{source.title}</span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[0.8125rem] text-text-muted tabular-nums">{count ? `Page ${source.page} of ${count}` : `Page ${source.page}`}</span>
                {/* A table whose version no sentence cites has no known version: show no badge rather than a blank one. */}
                {!source.version ? null : source.replaced ? (
                  <span className="rounded-full bg-high-alert-bg px-2 text-[0.75rem] leading-6 font-bold text-high-alert-text">{`Replaced: v${source.version}`}</span>
                ) : (
                  <span className="rounded-full bg-status-current-bg px-2 text-[0.75rem] leading-6 font-bold text-status-current-text">{`Current v${source.version}`}</span>
                )}
                {source.derived && <span className="text-[0.75rem] text-text-muted">From a flowchart: check the diagram</span>}
              </div>
            </div>
            {nav && (
              <div role="group" aria-label="Sources of this answer" className="flex flex-none items-center">
                <button type="button" onClick={() => nav.go(nav.index - 1)} aria-label="Previous source" className={iconButton}>
                  <ChevronLeft className="size-5" aria-hidden />
                </button>
                <span className="min-w-[3.25rem] text-center text-[0.8125rem] text-text-muted tabular-nums" aria-live="polite">
                  <span className="sr-only">Source </span>
                  {`${nav.index + 1} of ${nav.total}`}
                </span>
                <button type="button" onClick={() => nav.go(nav.index + 1)} aria-label="Next source" className={iconButton}>
                  <ChevronRight className="size-5" aria-hidden />
                </button>
              </div>
            )}
            <a
              href={`/api/protocols/${source.versionId}/file#page=${source.page}`}
              target="_blank"
              rel="noopener"
              aria-label="Open the full protocol in a new tab"
              title="Open the full protocol"
              className={iconButton}
            >
              <ExternalLink className="size-[18px]" aria-hidden />
            </a>
          </>
        )}
      </header>
      <div className="mx-3 mb-3 flex min-h-0 flex-1 items-start justify-center overflow-auto rounded-xl bg-bg-viewer p-5">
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
