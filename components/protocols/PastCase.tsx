"use client";

import { TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { NEW_CASE_EVENT } from "@/components/shell/NewCaseButton";
import { newTurn, reduceTurn, type Turn } from "@/hooks/useAskStream";
import type { CaseDetail, CaseTurn } from "@/lib/cases/repo";
import { COPY } from "@/lib/copy";
import { siblingSources, toSourceRef } from "./Answer";
import { QuickOpen } from "./QuickOpen";
import { SourceSplit } from "./SourceSplit";
import { Thread } from "./Thread";
import type { TurnActions } from "./TurnView";
import type { SourceRef } from "./types";
import { sourceKey } from "./Workspace";

const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });

/** A past case, read-only so two patients never mix (spec §7, US-8). */
export function PastCase({ detail }: { detail: CaseDetail }) {
  const router = useRouter();
  const replaced = useMemo(() => new Set(detail.superseded.map((s) => s.versionId)), [detail.superseded]);
  const mark = (s: SourceRef): SourceRef => ({ ...s, replaced: replaced.has(s.versionId) });

  const rebuilt = useMemo(() => detail.turns.map((t) => rebuildTurn(t, detail.id)), [detail]);
  // Which turns have their "how this answer was found" panel open (folded by default, as after a live answer).
  const [openThinking, setOpenThinking] = useState<Set<string>>(new Set());
  const turns: Turn[] = rebuilt.map((t) => ({ ...t, thinkingOpen: openThinking.has(t.id) }));

  const first = rebuilt.flatMap((t) => t.sentences)[0]?.citations[0];
  const [source, setSource] = useState<SourceRef | null>(first ? mark(toSourceRef(first)) : null);
  const [paneOpen, setPaneOpen] = useState(first !== undefined);
  const open = (s: SourceRef) => {
    setSource(mark(s));
    setPaneOpen(true);
  };

  const actions: TurnActions = {
    onOpen: open,
    onClarify: () => {},
    onOverride: () => {},
    onRefine: () => {},
    onToggleThinking: (id) =>
      setOpenThinking((s) => {
        const next = new Set(s);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      }),
  };

  const newCase = (question?: string) => {
    window.dispatchEvent(new Event(NEW_CASE_EVENT));
    router.push(question ? `/?q=${encodeURIComponent(question)}` : "/");
  };

  // "Ask again" re-asks the question whose answer cited the replaced version (else the last one).
  const staleQuestion =
    rebuilt.find((t) => t.sentences.some((s) => s.citations.some((c) => replaced.has(c.version_id))))?.question ??
    detail.turns.at(-1)?.question;

  return (
    <SourceSplit source={source} open={paneOpen} onOpenChange={setPaneOpen} siblings={siblingSources(turns, sourceKey(source))} onOpen={open}>
      <Thread
        turns={turns}
        readOnly
        protocolCount={null}
        skeletonDelayMs={0}
        activeKey={sourceKey(source)}
        actions={actions}
        header={detail.superseded.map((s) => (
          <div key={s.versionId} role="status" className="flex items-start gap-2.5 rounded-lg border-[1.5px] border-warning-border bg-warning-bg px-3.5 py-3 text-warning-text">
            <TriangleAlert className="mt-0.5 size-5 flex-none text-warning-icon" aria-hidden />
            <div>
              <p>{COPY.supersededBanner(s.title, s.old, s.new, formatDate(s.date))}</p>
              <button type="button" onClick={() => newCase(staleQuestion)} className="mt-2 min-h-10 rounded-md bg-brand px-3.5 text-[0.875rem] font-bold text-on-brand">
                Ask again in a new case
              </button>
            </div>
          </div>
        ))}
        footer={
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-bg-subtle py-2 pr-2 pl-4 text-[0.875rem] text-text-muted">
            <span>Past cases are read-only, so two patients never mix.</span>
            <button type="button" onClick={() => newCase()} className="ml-auto min-h-11 rounded-md border-[1.5px] border-brand bg-bg-surface px-4 font-bold text-brand-strong">
              Start a new case
            </button>
          </div>
        }
      />
      <QuickOpen onOpen={open} />
    </SourceSplit>
  );
}

/** A past turn exactly as it was shown live: its stored events replayed through the same reducer. */
export function rebuildTurn(t: CaseTurn, sessionId: string): Turn {
  if (t.events.length === 0) {
    // Events can be cleaned up after a while; fall back to the stored verified sentences.
    return { ...newTurn(t.queryId, t.question, 0), queryId: t.queryId, sessionId, phase: "done", doneStatus: t.status as Turn["doneStatus"], thinkingOpen: false, sentences: t.sentences };
  }
  const start = Date.parse(t.events[0].at);
  const turn = t.events.reduce((acc, e) => reduceTurn(acc, e.seq, e.type, e.payload, Date.parse(e.at)), newTurn(t.queryId, t.question, start));
  return { ...turn, queryId: t.queryId, sessionId, phase: "done", thinkingOpen: false };
}
