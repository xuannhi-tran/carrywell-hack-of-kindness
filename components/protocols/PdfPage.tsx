"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";
import { findQuoteRanges, highlightItem, type ItemRange, type TextItemLike } from "./highlight";

// The worker must be configured in the same module that renders <Document>/<Page>.
pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

const MAX_WIDTH = 620;

/** One protocol page, white and dimmed in dark mode (never inverted), with the cited quote marked. */
export default function PdfPage({
  versionId,
  page,
  quote,
  onPageCount,
}: {
  versionId: string;
  page: number;
  quote?: string;
  onPageCount: (n: number) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(MAX_WIDTH);
  const [ranges, setRanges] = useState<ItemRange[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [numPages, setNumPages] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.min(MAX_WIDTH, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    setRanges([]); // eslint-disable-line react-hooks/set-state-in-effect -- new page or quote
    setNotFound(false);
  }, [versionId, page, quote]);

  const onText = useCallback(
    ({ items }: { items: unknown[] }) => {
      if (!quote) return;
      const textItems = items.filter((i): i is TextItemLike => typeof (i as TextItemLike).str === "string");
      const found = findQuoteRanges(textItems, quote);
      setRanges(found);
      setNotFound(found.length === 0);
    },
    [quote],
  );

  const renderText = useCallback(
    ({ str, itemIndex }: { str: string; itemIndex: number }) => highlightItem(str, ranges, itemIndex),
    [ranges],
  );

  const scrollToMark = useCallback(() => {
    wrapRef.current?.querySelector("mark")?.scrollIntoView({ block: "center", behavior: "instant" });
  }, []);

  return (
    <div ref={wrapRef} className="flex w-full justify-center">
      <Document
        file={`/api/protocols/${versionId}/file`}
        onLoadSuccess={(doc) => {
          setNumPages(doc.numPages);
          onPageCount(doc.numPages);
        }}
        onLoadError={() => setNumPages(null)}
        loading={<div className="skeleton h-[800px] w-full max-w-[620px]" aria-label="Loading the protocol page" />}
        error={<p className="text-text-muted">This protocol page couldn&apos;t be loaded.</p>}
      >
        {numPages !== null && page >= 1 && page <= numPages ? (
          <Page
            pageNumber={page}
            width={width}
            renderAnnotationLayer={false}
            onGetTextSuccess={onText}
            customTextRenderer={renderText}
            onRenderTextLayerSuccess={scrollToMark}
            className={`shadow-paper ${notFound ? "ring-4 ring-source-highlight" : ""}`}
          />
        ) : numPages !== null ? (
          // Never ask pdf.js for a page the file doesn't have: it throws and takes the viewer down.
          <p role="status" className="text-text-muted">{`Page ${page} isn't in this protocol file. It has ${numPages} pages.`}</p>
        ) : null}
      </Document>
    </div>
  );
}
