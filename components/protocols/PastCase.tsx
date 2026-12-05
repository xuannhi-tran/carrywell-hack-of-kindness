"use client";

import { TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { NEW_CASE_EVENT } from "@/components/shell/NewCaseButton";
import type { Turn } from "@/hooks/useAskStream";
import type { CaseDetail } from "@/lib/cases/repo";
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

  const turns: Turn[] = detail.turns.map((t) => ({
    id: t.queryId,
    question: t.question,
    queryId: t.queryId,
    sessionId: detail.id,
    phase: "done",
    doneStatus: t.status as Turn["doneStatus"],
    startedAt: 0,
    lastSeq: 0,
    stages: [],
    thinking: "",
    thinkingOpen: false,
    refine: [],
    sentences: t.sentences,
    dropped: 0,
    fullTables: [],
  }));

  const first = detail.turns[0]?.sentences[0]?.citations[0];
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
    onToggleThinking: () => {},
  };

  const newCase = (question?: string) => {
    window.dispatchEvent(new Event(NEW_CASE_EVENT));
    router.push(question ? `/?q=${encodeURIComponent(question)}` : "/");
  };

  const lastQuestion = detail.turns.at(-1)?.question;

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
              <button type="button" onClick={() => newCase(lastQuestion)} className="mt-2 min-h-10 rounded-md bg-brand px-3.5 text-[0.875rem] font-bold text-on-brand">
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
