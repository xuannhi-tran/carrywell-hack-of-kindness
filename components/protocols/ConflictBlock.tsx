import { COPY } from "@/lib/copy";
import type { Passage } from "@/lib/protocols/types";
import { PlainMarkdown } from "./PlainMarkdown";
import { SafetyStrip } from "./SafetyStrip";
import type { SourceRef } from "./types";

const toSource = (p: Passage): SourceRef => ({ versionId: p.version_id, title: p.title, version: p.version, page: p.page_start, quote: p.source_text });

/** Two current protocols that disagree: shown side by side, never merged into one answer. */
export function ConflictBlock({ passages, onOpen }: { passages: Passage[]; onOpen: (s: SourceRef) => void }) {
  return (
    <div className="flex flex-col gap-4">
      <SafetyStrip heading={COPY.conflictHeading} notes={[{ id: "conflict", severity: "warning", text: COPY.conflictBody("instructions") }]} />
      <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2">
        {passages.map((p) => (
          <div key={p.chunk_id} className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-bg-surface p-4">
            <b className="text-text">{`${p.title} v${p.version}`}</b>
            <div className="flex-1">
              <PlainMarkdown md={p.display_md || p.source_text} />
            </div>
            <button type="button" onClick={() => onOpen(toSource(p))}
              className="min-h-10 self-start rounded-md border border-border-strong px-3 text-[0.8125rem] font-bold text-brand-strong transition-colors hover:bg-hover">
              {`Open page ${p.page_start}`}
            </button>
          </div>
        ))}
      </div>
      <p className="text-text-secondary">Check both pages and follow your senior clinician or the protocol owner.</p>
    </div>
  );
}

export { toSource as conflictSource };
