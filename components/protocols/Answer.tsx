import type { Turn, TurnSentence } from "@/hooks/useAskStream";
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
      className={`ml-1 inline-flex size-5 -translate-y-[0.1em] items-center justify-center rounded-full align-middle text-[0.6875rem] leading-none font-bold transition-colors ${
        active ? "bg-brand text-on-brand" : "bg-hover text-brand-strong hover:bg-brand hover:text-on-brand"
      }`}
    >
      {n}
    </button>
  );
}

/** The lead sentence, then body sentences, each followed by numbered markers for the pages behind it. */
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
    <div className="flex max-w-[640px] flex-col gap-3" aria-live={latest ? "polite" : undefined}>
      <p className={`${latest ? "text-[1.25rem]" : "text-[1.0625rem]"} leading-snug font-semibold text-pretty text-text tabular-nums`}>
        {lead.text}
        {marks(lead)}
      </p>
      {body.length > 0 && (
        <div className="flex flex-col gap-2">
          {body.map((s, i) => (
            <p key={i} className="text-pretty tabular-nums">
              {s.text}
              {marks(s)}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
