import type { Turn, TurnSentence } from "@/hooks/useAskStream";
import { SourceTag } from "./SourceTag";
import type { SourceRef } from "./types";

export function toSourceRef(c: TurnSentence["citations"][number]): SourceRef {
  return { versionId: c.version_id, title: c.title, version: c.version, page: c.page_no, quote: c.quote, derived: c.derived };
}

const keyOf = (s: SourceRef) => `${s.versionId}:${s.page}`;

/** One entry per distinct page cited, numbered in order of first citation. */
export function citedSources(sentences: TurnSentence[]): SourceRef[] {
  const seen = new Map<string, SourceRef>();
  for (const s of sentences) for (const c of s.citations) {
    const ref = toSourceRef(c);
    if (!seen.has(keyOf(ref))) seen.set(keyOf(ref), ref);
  }
  return [...seen.values()];
}

/** The numbered sources of the answer that cites the open page (newest first), for ‹ › in the pane. */
export function siblingSources(turns: Turn[], key: string | null): SourceRef[] {
  if (!key) return [];
  for (const t of [...turns].reverse()) {
    const list = citedSources(t.sentences);
    if (list.some((s) => keyOf(s) === key)) return list;
  }
  return [];
}

/** A numbered marker after a sentence: which page backs it. Opens that page in the pane. */
function CiteMark({ n, source, active, onOpen }: { n: number; source: SourceRef; active: boolean; onOpen: (s: SourceRef) => void }) {
  const where = `${source.title} v${source.version}, page ${source.page}`;
  return (
    <button
      type="button"
      onClick={() => onOpen(source)}
      aria-pressed={active}
      aria-label={`Source ${n}: ${where}`}
      title={where}
      className={`mx-0.5 inline-flex h-6 min-w-6 -translate-y-[0.1em] items-center justify-center rounded-full px-1.5 align-middle text-[0.75rem] leading-none font-bold transition-colors ${
        active ? "bg-brand text-on-brand" : "bg-hover text-brand-strong hover:bg-brand hover:text-on-brand"
      }`}
    >
      {n}
    </button>
  );
}

/** Lead sentence large, then body sentences, each followed by numbered markers; the numbered sources below. */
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
  const sources = citedSources(sentences);
  const number = new Map(sources.map((s, i) => [keyOf(s), i + 1]));
  const marks = (s: TurnSentence) => {
    const keys = [...new Set(s.citations.map((c) => keyOf(toSourceRef(c))))];
    return keys.map((k) => (
      <CiteMark key={k} n={number.get(k)!} source={sources[number.get(k)! - 1]} active={activeKey === k} onOpen={onOpen} />
    ));
  };
  const [lead, ...body] = sentences;
  return (
    <div className="flex max-w-[620px] flex-col gap-2.5" aria-live={latest ? "polite" : undefined}>
      <p className={`${latest ? "text-[1.375rem]" : "text-[1.125rem]"} leading-[1.3] font-bold text-brand-strong tabular-nums`}>
        {lead.text}
        {marks(lead)}
      </p>
      {body.map((s, i) => (
        <p key={i} className="tabular-nums">
          {s.text}
          {marks(s)}
        </p>
      ))}
      {sources.length > 0 && (
        <div className="mt-1 flex flex-col gap-1.5">
          <span className="text-[0.75rem] font-bold tracking-wide text-text-muted uppercase">Sources</span>
          <div className="flex flex-wrap gap-2">
            {sources.map((src, i) => (
              <SourceTag key={keyOf(src)} index={i + 1} source={src} active={activeKey === keyOf(src)} onOpen={onOpen} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
