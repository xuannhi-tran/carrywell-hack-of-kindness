import { SourceTag } from "./SourceTag";
import type { SourceRef } from "./types";

const keyOf = (s: SourceRef) => `${s.versionId}:${s.page}`;

/** The pages an answer cites, numbered like the markers in its sentences. */
export function SourcesRow({ sources, activeKey, onOpen }: { sources: SourceRef[]; activeKey: string | null; onOpen: (s: SourceRef) => void }) {
  if (sources.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[0.8125rem] text-text-muted">{sources.length === 1 ? "Source" : "Sources"}</span>
      {sources.map((src, i) => (
        <SourceTag key={keyOf(src)} index={i + 1} source={src} active={activeKey === keyOf(src)} onOpen={onOpen} />
      ))}
    </div>
  );
}
