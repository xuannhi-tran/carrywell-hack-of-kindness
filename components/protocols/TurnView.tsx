"use client";

import type { Turn } from "@/hooks/useAskStream";
import { useDelayedFlag } from "@/hooks/useDelayedFlag";
import { limits } from "@/config/v1.json";
import { COPY } from "@/lib/copy";
import type { Override, Population } from "@/lib/protocols/types";
import { Answer, citedSources } from "./Answer";
import { ClarifyCard } from "./ClarifyCard";
import { ConflictBlock } from "./ConflictBlock";
import { NoMatchCard } from "./NoMatchCard";
import { PassagesList } from "./PassagesList";
import { ProtocolTables } from "./ProtocolTables";
import { QuestionBubble } from "./QuestionBubble";
import { ReadAs } from "./ReadAs";
import { RefineChips } from "./RefineChips";
import { safetyNotes } from "./safety";
import { SafetyStrip } from "./SafetyStrip";
import { AnswerSkeleton } from "./Skeletons";
import { SourcesRow } from "./SourcesRow";
import { ThinkingPanel } from "./ThinkingPanel";
import type { SourceRef } from "./types";

export interface TurnActions {
  onOpen: (s: SourceRef) => void;
  onClarify: (turn: Turn, choice: string) => void;
  onOverride: (turn: Turn, o: Override) => void;
  onRefine: (turn: Turn, p: Population) => void;
  onToggleThinking: (id: string) => void;
}

/** Server error codes in plain words; anything else (already a sentence) shows as it is. */
function errorText(code: string | undefined): string | undefined {
  if (code === "question_invalid") return "Questions need 1 to 1,000 characters.";
  if (code === "rate_limited_visitor") return COPY.rateLimitedVisitor(limits.questions_per_visitor_per_hour);
  if (code === "rate_limited_visitor_day") return COPY.rateLimitedVisitorDay(limits.questions_per_visitor_per_day);
  if (code === "rate_limited_site") return COPY.rateLimitedSite;
  return code;
}

/** Document title and version by version_id, from the turn's citations (names a table's source). */
function titlesOf(turn: Turn): Map<string, { title: string; version: string }> {
  const m = new Map<string, { title: string; version: string }>();
  for (const s of turn.sentences) for (const c of s.citations) if (!m.has(c.version_id)) m.set(c.version_id, { title: c.title, version: c.version });
  return m;
}

export function TurnView({
  turn,
  latest,
  readOnly,
  protocolCount,
  skeletonDelayMs,
  activeKey,
  actions,
}: {
  turn: Turn;
  latest: boolean;
  readOnly: boolean;
  protocolCount: number | null;
  skeletonDelayMs: number;
  activeKey: string | null;
  actions: TurnActions;
}) {
  const live = turn.phase === "streaming";
  const hasContent =
    turn.sentences.length > 0 || Boolean(turn.clarification || turn.noMatch || turn.conflict || turn.unverified || turn.fallback || turn.documents || turn.outOfScope);
  const showSkeleton = useDelayedFlag(live && !hasContent, skeletonDelayMs);
  const showThinking = turn.stages.length > 0 || turn.thinking.length > 0;

  const showReadAs = Boolean(turn.interpretation && !turn.clarification && !readOnly);
  // Fixed order for every answer: what to do, what to watch for, the protocol's own table, where it came from.
  return (
    <article className="flex flex-col gap-4" aria-label={`Question: ${turn.question}`}>
      <QuestionBubble text={turn.label ?? turn.question} />
      {(showThinking || showReadAs) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {showThinking && (
            <ThinkingPanel live={live} open={turn.thinkingOpen} seconds={turn.thoughtSeconds} stages={turn.stages} thinking={turn.thinking}
              onToggle={() => actions.onToggleThinking(turn.id)} />
          )}
          {showReadAs && <ReadAs interpretation={turn.interpretation!} onChange={(o) => actions.onOverride(turn, o)} />}
        </div>
      )}
      {showSkeleton && <AnswerSkeleton />}

      {turn.clarification && (
        <ClarifyCard term={turn.clarification.term} options={turn.clarification.options} disabled={readOnly}
          onPick={(choice) => actions.onClarify(turn, choice)} />
      )}
      {turn.outOfScope && <p role="status" className="text-text-secondary">{turn.outOfScope}</p>}
      {turn.noMatch && (
        <NoMatchCard closest={turn.noMatch} protocolCount={protocolCount}
          onOpen={(d) => actions.onOpen({ versionId: d.version_id, title: d.title, version: d.version, page: 1 })} />
      )}
      {turn.conflict && <ConflictBlock passages={turn.conflict} onOpen={actions.onOpen} />}
      {!turn.conflict && <Answer sentences={turn.sentences} latest={latest} activeKey={activeKey} onOpen={actions.onOpen} />}
      <SafetyStrip notes={safetyNotes({ question: turn.question, hasHighAlert: turn.fullTables.length > 0, dropped: turn.dropped, backupChecker: turn.backupChecker })} />
      <ProtocolTables tables={turn.fullTables} titles={titlesOf(turn)} onOpen={actions.onOpen} />
      {!turn.conflict && <SourcesRow sources={citedSources(turn.sentences)} activeKey={activeKey} onOpen={actions.onOpen} />}
      {turn.unverified && <PassagesList intro={COPY.unverified} passages={turn.unverified} onOpen={actions.onOpen} />}
      {turn.fallback && <PassagesList intro={COPY.fallbackIntro(turn.fallback.reason)} passages={turn.fallback.passages} onOpen={actions.onOpen} />}
      {turn.documents && (
        <NoMatchCard closest={turn.documents} protocolCount={protocolCount}
          onOpen={(d) => actions.onOpen({ versionId: d.version_id, title: d.title, version: d.version, page: 1 })} />
      )}
      {!readOnly && turn.refine.length > 0 && <RefineChips options={turn.refine} onPick={(p) => actions.onRefine(turn, p)} />}
      {turn.phase === "error" && (
        <p role="alert" className="text-danger">{errorText(turn.error)}</p>
      )}
    </article>
  );
}
