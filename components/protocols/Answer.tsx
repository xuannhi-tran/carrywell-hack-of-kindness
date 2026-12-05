import type { TurnSentence } from "@/hooks/useAskStream";
import { SourceTag } from "./SourceTag";
import type { SourceRef } from "./types";

export function toSourceRef(c: TurnSentence["citations"][number]): SourceRef {
  return { versionId: c.version_id, title: c.title, version: c.version, page: c.page_no, quote: c.quote, derived: c.derived };
}

/** Lead sentence large, then body sentences; one source tag per distinct page cited. */
export function Answer({
  sentences,
  latest,
  activeKey,
  onOpen,
}: {
  sentences: TurnSentence[];
  latest: boolean;
  activeKey: string | null;
  onOpen: (s: SourceRef) => void;
}) {
  if (sentences.length === 0) return null;
  const [lead, ...body] = sentences;
  const sources = new Map<string, SourceRef>();
  for (const s of sentences) for (const c of s.citations) {
    const key = `${c.version_id}:${c.page_no}`;
    if (!sources.has(key)) sources.set(key, toSourceRef(c));
  }
  return (
    <div className="flex max-w-[620px] flex-col gap-2.5" aria-live={latest ? "polite" : undefined}>
      <p className={`${latest ? "text-[1.375rem]" : "text-[1.125rem]"} leading-[1.3] font-bold text-brand-strong tabular-nums`}>{lead.text}</p>
      {body.map((s, i) => <p key={i} className="tabular-nums">{s.text}</p>)}
      <div className="flex flex-wrap gap-2">
        {[...sources.entries()].map(([key, src]) => (
          <SourceTag key={key} source={src} active={activeKey === key} onOpen={onOpen} />
        ))}
      </div>
    </div>
  );
}
