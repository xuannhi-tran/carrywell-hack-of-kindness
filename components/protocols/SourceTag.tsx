import { FileText } from "lucide-react";
import type { SourceRef } from "./types";

export function SourceTag({ source, active, onOpen }: { source: SourceRef; active: boolean; onOpen: (s: SourceRef) => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => onOpen(source)}
      className={`inline-flex min-h-[34px] items-center gap-1.5 self-start rounded-sm border px-2.5 text-[0.8125rem] ${
        active ? "border-brand bg-brand text-on-brand" : "border-border-strong bg-bg-subtle text-brand-strong transition-colors hover:border-brand hover:bg-hover"
      }`}
    >
      <FileText className="size-4" aria-hidden />
      {`${source.title} v${source.version} · page ${source.page}`}
      {source.derived && <span className="ml-1 text-[0.75rem] opacity-90">From a flowchart: check the diagram</span>}
    </button>
  );
}
