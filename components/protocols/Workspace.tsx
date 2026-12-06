"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { CASES_CHANGED_EVENT } from "@/components/shell/CasesNav";
import { NEW_CASE_EVENT } from "@/components/shell/NewCaseButton";
import { useAskStream, type Turn } from "@/hooks/useAskStream";
import { COPY } from "@/lib/copy";
import { siblingSources, toSourceRef } from "./Answer";
import { Composer } from "./Composer";
import { conflictSource } from "./ConflictBlock";
import { QuickOpen } from "./QuickOpen";
import { SourceSplit } from "./SourceSplit";
import { Thread } from "./Thread";
import type { TurnActions } from "./TurnView";
import type { SourceRef } from "./types";

export const sourceKey = (s: SourceRef | null) => (s ? `${s.versionId}:${s.page}` : null);

export function Workspace({ protocolCount, maxChars, skeletonDelayMs }: { protocolCount: number; maxChars: number; skeletonDelayMs: number }) {
  const { turns, ask, stop, reset, toggleThinking, state } = useAskStream();
  const [source, setSource] = useState<SourceRef | null>(null);
  const [paneOpen, setPaneOpen] = useState(false);
  // Any request to see a page (tag, Ctrl+K, closest match) also brings the pane back.
  const open = useCallback((s: SourceRef) => {
    setSource(s);
    setPaneOpen(true);
  }, []);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const last = turns.at(-1);

  // New case: forget everything about the previous patient.
  useEffect(() => {
    const onNew = () => {
      reset();
      setSource(null);
      setPaneOpen(false);
      composerRef.current?.focus();
    };
    window.addEventListener(NEW_CASE_EVENT, onNew);
    return () => window.removeEventListener(NEW_CASE_EVENT, onNew);
  }, [reset]);

  // A reloaded ?case= URL has no live state: start fresh rather than mixing cases.
  useEffect(() => {
    if (turns.length === 0 && params.get("case")) router.replace(pathname);
    if (params.get("q")) composerRef.current?.focus();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- first load only

  // Slide the first cited page of the newest answer in as soon as it arrives.
  const firstCitation = last?.sentences[0]?.citations[0];
  useEffect(() => {
    if (firstCitation) open(toSourceRef(firstCitation)); // eslint-disable-line react-hooks/set-state-in-effect -- follow the stream
  }, [firstCitation, open]);

  // Two protocols disagree: open the first one's page, as an answer opens its first citation.
  const firstConflict = last?.conflict?.[0];
  useEffect(() => {
    if (firstConflict) open(conflictSource(firstConflict)); // eslint-disable-line react-hooks/set-state-in-effect -- follow the stream
  }, [firstConflict, open]);

  // When an answer finishes: focus the composer, refresh the case list, mark the case in the URL.
  const lastPhase = last?.phase;
  const lastSession = last?.sessionId;
  useEffect(() => {
    if (lastPhase !== "done") return;
    composerRef.current?.focus();
    window.dispatchEvent(new Event(CASES_CHANGED_EVENT));
    if (lastSession && params.get("case") !== lastSession) router.replace(`/?case=${lastSession}`);
  }, [lastPhase, lastSession]); // eslint-disable-line react-hooks/exhaustive-deps -- react to completion only

  // Prefetch every cited protocol file as sentences arrive, so a source tag opens instantly.
  const prefetched = useRef(new Set<string>());
  const citedVersions = (last?.sentences ?? []).flatMap((s) => s.citations.map((c) => c.version_id)).join(",");
  useEffect(() => {
    for (const v of citedVersions.split(",").filter(Boolean)) {
      if (prefetched.current.has(v)) continue;
      prefetched.current.add(v);
      void fetch(`/api/protocols/${v}/file`).catch(() => prefetched.current.delete(v));
    }
  }, [citedVersions]);

  const actions: TurnActions = {
    onOpen: open,
    onClarify: (t: Turn, choice) => {
      if (t.clarification) void ask(t.question, { clarification: { term: t.clarification.term, choice } });
    },
    onOverride: (t, override) => void ask(t.question, { override, refinesQueryId: t.queryId }),
    onRefine: (t, population) => void ask(t.question, { override: { population }, refinesQueryId: t.queryId }),
    onToggleThinking: toggleThinking,
  };

  const send = useCallback((q: string) => void ask(q), [ask]);

  return (
    <SourceSplit source={source} open={paneOpen} onOpenChange={setPaneOpen} siblings={siblingSources(turns, sourceKey(source))} onOpen={open}>
      <Thread
        turns={turns}
        protocolCount={protocolCount}
        skeletonDelayMs={skeletonDelayMs}
        activeKey={sourceKey(source)}
        actions={actions}
        empty={
          <div className="flex max-w-[620px] flex-col items-center gap-3">
            <h1 className="text-[2rem] leading-tight font-bold text-balance">{COPY.emptyHeading}</h1>
            <p className="text-pretty text-text-secondary">{COPY.emptyBody(protocolCount)}</p>
            {protocolCount > 0 && (
              <div role="group" aria-label={COPY.suggestedLabel} className="mt-2 flex flex-wrap justify-center gap-2">
                {COPY.suggestedQuestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => send(q)}
                    className="min-h-11 rounded-full border border-border bg-bg-surface px-4 text-[0.875rem] text-text transition-colors hover:border-brand hover:bg-hover"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
            <p className="mt-1 text-[0.8125rem] text-text-muted">
              {COPY.quickOpenHint}{" "}
              <kbd className="rounded-xs border border-border-strong bg-bg-surface px-1.5 font-sans text-[0.75rem]">Ctrl</kbd>{" "}
              <kbd className="rounded-xs border border-border-strong bg-bg-surface px-1.5 font-sans text-[0.75rem]">K</kbd>
            </p>
          </div>
        }
        footer={<Composer ref={composerRef} initialValue={params.get("q") ?? ""} hasTurns={turns.length > 0} busy={state === "streaming"} maxChars={maxChars} onSend={send} onStop={stop} />}
      />
      <QuickOpen onOpen={open} />
    </SourceSplit>
  );
}
