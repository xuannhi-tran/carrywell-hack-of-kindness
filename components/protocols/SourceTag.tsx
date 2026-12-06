import { FileText } from "lucide-react";
import type { SourceRef } from "./types";

/** A cited page. With an index it carries the same number as the markers in the answer. */
export function SourceTag({ source, active, index, onOpen }: { source: SourceRef; active: boolean; index?: number; onOpen: (s: SourceRef) => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => onOpen(source)}
      className={`inline-flex min-h-9 max-w-full min-w-0 items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-left text-[0.8125rem] break-words transition-colors ${
        active ? "border-brand bg-question text-brand-strong" : "border-border bg-bg-surface text-brand-strong hover:border-brand hover:bg-hover"
      }`}
    >
      {index !== undefined ? (
        <span aria-hidden className={`inline-flex size-6 flex-none items-center justify-center rounded-full text-[0.75rem] font-bold ${active ? "bg-brand text-on-brand" : "bg-hover"}`}>
          {index}
        </span>
      ) : (
        <FileText className="ml-1 size-4 flex-none" aria-hidden />
      )}
      {`${source.title} v${source.version} · page ${source.page}`}
      {source.derived && <span className="text-[0.75rem] opacity-90">From a flowchart: check the diagram</span>}
    </button>
  );
}
