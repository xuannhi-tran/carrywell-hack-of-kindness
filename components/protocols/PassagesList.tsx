import type { Passage } from "@/lib/protocols/types";
import type { SourceRef } from "./types";

const SNIPPET = 220;

export function PassagesList({ intro, passages, onOpen }: { intro: string; passages: Passage[]; onOpen: (s: SourceRef) => void }) {
  return (
    <div className="flex max-w-[620px] flex-col gap-3">
      <p role="status" className="text-text-secondary">{intro}</p>
      <ul className="flex flex-col gap-2">
        {passages.map((p) => (
          <li key={p.chunk_id}>
            <button type="button" onClick={() => onOpen({ versionId: p.version_id, title: p.title, version: p.version, page: p.page_start, quote: p.source_text, derived: p.derived })}
              className="flex w-full flex-col gap-1 rounded-lg border border-border bg-bg-surface px-3.5 py-2.5 text-left hover:border-border-strong">
              <b className="text-[0.875rem] text-brand-strong">{`${p.title} v${p.version} · page ${p.page_start}`}</b>
              <span className="text-[0.875rem] text-text-secondary">
                {p.source_text.length > SNIPPET ? `${p.source_text.slice(0, SNIPPET)}…` : p.source_text}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
