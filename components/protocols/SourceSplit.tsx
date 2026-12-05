"use client";

import { FileText, PanelRightOpen } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { SourceViewer } from "./SourceViewer";
import type { SourceRef } from "./types";

/**
 * Source pane proportions (share of the area right of the cases rail).
 * 44% keeps a portrait A4 page legible (PdfPage caps at 620 px) while the answer column keeps
 * ~760 px of reading width on a 1440–1920 px screen. Clamped so neither side gets cramped.
 */
const DEFAULT_RATIO = 0.44;
const MIN_RATIO = 0.3;
const MAX_RATIO = 0.6;
const MIN_PX = 360;
const KEY_STEP = 0.02;
const STORAGE_KEY = "cw.sourcePane";

const clamp = (r: number) => Math.min(MAX_RATIO, Math.max(MIN_RATIO, r));

function readRatio(): number {
  try {
    const n = Number(localStorage.getItem(STORAGE_KEY));
    return n ? clamp(n) : DEFAULT_RATIO;
  } catch {
    return DEFAULT_RATIO;
  }
}

/**
 * The case and its source, Copilot-style: the answer takes the full width until a passage is
 * cited, then the protocol page slides in from the right. It can be hidden, reopened and resized.
 * Below 1024 px the pane overlays the answer as a sheet instead of squeezing it.
 */
export function SourceSplit({
  source,
  open,
  onOpenChange,
  siblings = [],
  onOpen,
  children,
}: {
  source: SourceRef | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The numbered sources of the answer the open page belongs to, for ‹ › in the pane. */
  siblings?: SourceRef[];
  onOpen?: (s: SourceRef) => void;
  children: ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [ratio, setRatio] = useState(DEFAULT_RATIO);
  const [dragging, setDragging] = useState(false);
  const [boxWidth, setBoxWidth] = useState(0);
  const shown = open && source !== null;
  const at = source ? siblings.findIndex((s) => s.versionId === source.versionId && s.page === source.page) : -1;
  const nav =
    onOpen && at >= 0 && siblings.length > 1
      ? { index: at, total: siblings.length, go: (i: number) => onOpen(siblings[(i + siblings.length) % siblings.length]) }
      : undefined;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBoxWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    setRatio(readRatio()); // eslint-disable-line react-hooks/set-state-in-effect -- browser-only storage
  }, []);

  const save = useCallback((r: number) => {
    try {
      localStorage.setItem(STORAGE_KEY, String(r));
    } catch {
      // storage unavailable: the default applies next time
    }
  }, []);

  // Esc hides the pane, as in other side panels.
  useEffect(() => {
    if (!shown) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector("[role=dialog]")) onOpenChange(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shown, onOpenChange]);

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  }
  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!dragging || !containerRef.current) return;
    const box = containerRef.current.getBoundingClientRect();
    setRatio(clamp((box.right - e.clientX) / box.width));
  }
  function onPointerUp() {
    if (!dragging) return;
    setDragging(false);
    save(ratio);
  }
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const keys: Record<string, number> = {
      ArrowLeft: clamp(ratio + KEY_STEP),
      ArrowRight: clamp(ratio - KEY_STEP),
      Home: MAX_RATIO,
      End: MIN_RATIO,
    };
    const next = keys[e.key];
    if (next === undefined) return;
    e.preventDefault();
    setRatio(next);
    save(next);
  }

  // Pixels, not %, so the pane's content keeps its final width while the outer box animates.
  const paneWidth = `${Math.round(Math.max(MIN_PX, ratio * (boxWidth || 1200)))}px`;

  return (
    <div
      ref={containerRef}
      style={{ "--pane-w": paneWidth } as CSSProperties}
      className={`relative flex min-h-0 min-w-0 flex-[1_1_0] ${dragging ? "cursor-col-resize select-none" : ""}`}
    >
      <div className="relative flex min-h-0 min-w-0 flex-1">
        {children}
        {source && !shown && (
          <button
            type="button"
            onClick={() => onOpenChange(true)}
            aria-label={`Show source: ${source.title}, page ${source.page}`}
            className="absolute top-3 right-3 z-10 inline-flex min-h-10 max-w-[min(320px,60%)] items-center gap-2 rounded-full border border-border bg-bg-surface/95 py-1 pr-3.5 pl-2.5 text-[0.8125rem] font-bold text-brand-strong shadow-paper backdrop-blur transition-colors animate-in fade-in slide-in-from-right-2 hover:border-brand hover:bg-hover"
          >
            <PanelRightOpen className="size-4 flex-none" aria-hidden />
            <FileText className="size-4 flex-none text-text-muted" aria-hidden />
            <span className="truncate">{source.title}</span>
            <span className="flex-none font-normal text-text-muted">{`p. ${source.page}`}</span>
          </button>
        )}
      </div>

      {/* Narrow screens: dim the answer behind the sheet; a tap outside closes it. */}
      {shown && (
        <button
          type="button"
          aria-label="Hide source"
          tabIndex={-1}
          onClick={() => onOpenChange(false)}
          className="absolute inset-0 z-20 bg-text/20 animate-in fade-in lg:hidden"
        />
      )}

      {/* Resize handle (wide screens only). */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize source pane"
        aria-valuemin={Math.round(MIN_RATIO * 100)}
        aria-valuemax={Math.round(MAX_RATIO * 100)}
        aria-valuenow={Math.round(ratio * 100)}
        aria-hidden={!shown}
        tabIndex={shown ? 0 : -1}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
        onDoubleClick={() => {
          setRatio(DEFAULT_RATIO);
          save(DEFAULT_RATIO);
        }}
        className={`group relative hidden w-3 flex-none cursor-col-resize items-center justify-center lg:flex ${shown ? "" : "lg:hidden"}`}
      >
        <span className={`h-10 w-1 rounded-full transition-colors ${dragging ? "bg-brand" : "bg-border-strong/70 group-hover:bg-brand"}`} />
      </div>

      {/* The pane: its content keeps a fixed width while the outer box animates, so the PDF renders once. */}
      <div
        inert={!shown}
        className={`flex-none overflow-hidden ease-out max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-30 ${
          dragging ? "" : "transition-[width,opacity,translate] duration-(--duration-slow)"
        } ${shown ? "w-[min(92vw,560px)] opacity-100 lg:w-(--pane-w)" : "pointer-events-none w-0 translate-x-6 opacity-0"}`}
      >
        <div className="h-full w-[min(92vw,560px)] lg:w-(--pane-w) max-lg:shadow-dialog">
          <SourceViewer source={source} nav={nav} onHide={() => onOpenChange(false)} />
        </div>
      </div>
    </div>
  );
}
