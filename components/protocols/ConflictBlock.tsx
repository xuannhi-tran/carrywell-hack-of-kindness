import { TriangleAlert } from "lucide-react";
import { COPY } from "@/lib/copy";
import type { Passage } from "@/lib/protocols/types";
import type { SourceRef } from "./types";

export function ConflictBlock({ passages, onOpen }: { passages: Passage[]; onOpen: (s: SourceRef) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <div role="status" className="flex items-start gap-2.5 rounded-lg border-[1.5px] border-warning-border bg-warning-bg px-3.5 py-3 text-warning-text">
        <TriangleAlert className="mt-0.5 size-5 flex-none text-warning-icon" aria-hidden />
        <div>
          <h2 className="font-bold">{COPY.conflictHeading}</h2>
          <p>{COPY.conflictBody("instructions")}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        {passages.map((p) => (
          <div key={p.chunk_id} className="flex min-w-0 flex-[1_1_220px] flex-col gap-2 rounded-lg border border-border bg-bg-surface p-3.5">
            <b>{`${p.title} v${p.version}`}</b>
            <p className="text-text-secondary">{p.source_text}</p>
            <button type="button" onClick={() => onOpen({ versionId: p.version_id, title: p.title, version: p.version, page: p.page_start, quote: p.source_text })}
              className="min-h-10 self-start rounded-md border border-border-strong px-3 text-[0.8125rem] font-bold text-brand-strong">
              {`Open page ${p.page_start}`}
            </button>
          </div>
        ))}
      </div>
      <p className="text-text-secondary">Check both pages and follow your senior clinician or the protocol owner.</p>
    </div>
  );
}
