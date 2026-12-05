import { FileText } from "lucide-react";
import type { SourceRef } from "./types";

/** A cited page. With an index it carries the same number as the markers in the answer. */
export function SourceTag({ source, active, index, onOpen }: { source: SourceRef; active: boolean; index?: number; onOpen: (s: SourceRef) => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => onOpen(source)}
      className={`inline-flex min-h-[34px] items-center gap-1.5 self-start rounded-full border py-1 pr-3 pl-1.5 text-[0.8125rem] transition-colors ${
        active ? "border-brand bg-brand text-on-brand" : "border-border bg-bg-surface text-brand-strong hover:border-brand hover:bg-hover"
      }`}
    >
      {index !== undefined ? (
        <span aria-hidden className={`inline-flex size-6 flex-none items-center justify-center rounded-full text-[0.75rem] font-bold ${active ? "bg-on-brand/20" : "bg-hover"}`}>
          {index}
        </span>
      ) : (
        <FileText className="ml-1 size-4" aria-hidden />
      )}
      {`${source.title} v${source.version} · page ${source.page}`}
      {source.derived && <span className="ml-1 text-[0.75rem] opacity-90">From a flowchart: check the diagram</span>}
    </button>
  );
}
