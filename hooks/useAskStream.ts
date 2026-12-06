"use client";

import { fetchEventSource } from "@microsoft/fetch-event-source";
import { useCallback, useRef, useState } from "react";
import { TITLE_MAX, announceCase } from "@/lib/cases/optimistic";
import type { Citation, Clarification, DoneStatus, Interpretation, Override, Passage, Population } from "@/lib/protocols/types";

// Client state for one case: each question is a turn built from the SSE events (spec §9).

export interface TurnSentence {
  text: string;
  citations: Citation[];
}

export interface Turn {
  id: string; // client_request_id
  question: string;
  /** What the question bubble shows when it differs from the question sent (a clarified abbreviation). */
  label?: string;
  queryId?: string;
  sessionId?: string;
  phase: "streaming" | "done" | "error";
  doneStatus?: DoneStatus;
  error?: string;
  startedAt: number;
  lastSeq: number;
  stages: { name: string; ms: number; summary: string }[];
  thinking: string;
  thinkingOpen: boolean;
  thoughtSeconds?: number;
  interpretation?: Interpretation;
  refine: { population: Population; label: string; version_ids: string[] }[];
  sentences: TurnSentence[];
  dropped: number;
  /** A backup model ran the safety checks because Jev was unavailable. */
  backupChecker: boolean;
  clarification?: { term: string; options: string[] };
  noMatch?: { version_id: string; title: string; version: string }[];
  conflict?: Passage[];
  unverified?: Passage[];
  fallback?: { passages: Passage[]; reason: string };
  documents?: { version_id: string; title: string; version: string; page_no?: number }[];
  outOfScope?: string;
  fullTables: { chunk_id: string; version_id: string; page_no: number; markdown: string }[];
}

/** The question as the clinician meant it: the chosen meaning in place of the abbreviation. */
export function clarifiedQuestion(question: string, c: { term: string; choice: string }): string {
  const escaped = c.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const term = new RegExp(`\\b${escaped}\\b`, "i");
  return term.test(question) ? question.replace(term, c.choice) : `${question} (${c.term}: ${c.choice})`;
}

export function newTurn(id: string, question: string, now: number): Turn {
  return {
    id,
    question,
    phase: "streaming",
    startedAt: now,
    lastSeq: 0,
    stages: [],
    thinking: "",
    thinkingOpen: true,
    refine: [],
    sentences: [],
    dropped: 0,
    backupChecker: false,
    fullTables: [],
  };
}

/** Applies one SSE event. Events at or below lastSeq were already applied (resume overlap). */
export function reduceTurn(t: Turn, seq: number, type: string, data: unknown, now: number): Turn {
  if (seq <= t.lastSeq) return t;
  const d = data as Record<string, never>;
  const next: Turn = { ...t, lastSeq: seq };
  switch (type) {
    case "started":
      return { ...next, queryId: d.query_id, sessionId: d.session_id, ...(d.clarification ? { label: clarifiedQuestion(t.question, d.clarification) } : {}) };
    case "stage":
      return { ...next, stages: [...t.stages, data as Turn["stages"][number]] };
    case "thinking":
      return { ...next, thinking: t.thinking + (d.delta as string) };
    case "interpretation":
      return { ...next, interpretation: data as Interpretation };
    case "refine_options":
      return { ...next, refine: d.options };
    case "clarification_needed":
      return { ...next, clarification: data as Turn["clarification"] };
    case "no_match":
      return { ...next, noMatch: d.closest };
    case "sentence":
      return { ...next, sentences: [...t.sentences, data as TurnSentence] };
    case "unverified_sentence_dropped":
      return { ...next, dropped: t.dropped + 1 };
    case "full_table":
      return { ...next, fullTables: [...t.fullTables, data as Turn["fullTables"][number]] };
    case "conflict":
      return { ...next, conflict: d.passages };
    case "retract":
      return { ...next, sentences: [] };
    case "documents":
      return { ...next, documents: d.documents };
    case "out_of_scope":
      return { ...next, outOfScope: d.message };
    case "unverified":
      return { ...next, unverified: d.passages };
    case "fallback":
      return { ...next, fallback: data as Turn["fallback"] };
    case "notice":
      return { ...next, backupChecker: true };
    case "rate_limited":
      return { ...next, phase: "error", error: `rate_limited_${(data as { scope: string }).scope}`, thinkingOpen: false };
    case "done":
      return {
        ...next,
        phase: "done",
        doneStatus: d.status,
        thinkingOpen: false,
        thoughtSeconds: Math.max(1, Math.round((now - t.startedAt) / 1000)),
      };
    default:
      return next;
  }
}

export interface AskOptions {
  clarification?: Clarification;
  override?: Override;
  refinesQueryId?: string;
}

const MAX_RESUMES = 3;
export const CONNECTION_LOST = "Connection lost. Try again";

class StreamClosed extends Error {}
class FatalStreamError extends Error {}

export function useAskStream() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const turnsRef = useRef<Turn[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  const update = useCallback((id: string, fn: (t: Turn) => Turn) => {
    turnsRef.current = turnsRef.current.map((t) => (t.id === id ? fn(t) : t));
    setTurns(turnsRef.current);
  }, []);

  const current = (id: string) => turnsRef.current.find((t) => t.id === id);

  const stream = useCallback(
    async (id: string, url: string, init: { method: "GET" | "POST"; body?: string; lastEventId?: number }, signal: AbortSignal) => {
      await fetchEventSource(url, {
        method: init.method,
        body: init.body,
        headers: {
          "content-type": "application/json",
          ...(init.lastEventId ? { "last-event-id": String(init.lastEventId) } : {}),
        },
        signal,
        openWhenHidden: true,
        async onopen(res) {
          if (res.ok) return;
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          throw new FatalStreamError(body.error ?? `HTTP ${res.status}`);
        },
        onmessage(ev) {
          if (!ev.event) return;
          const seq = Number(ev.id);
          const data = ev.data ? (JSON.parse(ev.data) as unknown) : {};
          update(id, (t) => reduceTurn(t, seq, ev.event, data, Date.now()));
          if (ev.event === "started") announceCase({ kind: "resolve", tempId: id, sessionId: (data as { session_id: string }).session_id });
        },
        onclose() {
          throw new StreamClosed();
        },
        onerror(err) {
          throw err; // no automatic retry: we resume ourselves with Last-Event-ID
        },
      });
    },
    [update],
  );

  const ask = useCallback(
    async (question: string, opts: AskOptions = {}) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const id = crypto.randomUUID();
      const sessionId = [...turnsRef.current].reverse().find((t) => t.sessionId)?.sessionId;
      const turn = newTurn(id, question, Date.now());
      if (opts.clarification) turn.label = clarifiedQuestion(question, opts.clarification);
      turnsRef.current = [...turnsRef.current, turn];
      setTurns(turnsRef.current);
      const at = new Date().toISOString();
      if (sessionId) announceCase({ kind: "touch", sessionId, at });
      else announceCase({ kind: "add", tempId: id, title: question.slice(0, TITLE_MAX), at });

      const body = JSON.stringify({
        client_request_id: id,
        question,
        ...(sessionId ? { session_id: sessionId } : {}),
        ...(opts.clarification ? { clarification: opts.clarification } : {}),
        ...(opts.override ? { override: opts.override } : {}),
        ...(opts.refinesQueryId ? { refines_query_id: opts.refinesQueryId } : {}),
      });

      let attempt = 0;
      for (;;) {
        try {
          const t = current(id);
          if (attempt === 0) await stream(id, "/api/protocols/ask", { method: "POST", body }, controller.signal);
          else if (t?.queryId) {
            await stream(id, `/api/protocols/ask/${t.queryId}/stream`, { method: "GET", lastEventId: t.lastSeq }, controller.signal);
          } else {
            // Never got the query id: re-post; the same client_request_id attaches to the original query.
            await stream(id, "/api/protocols/ask", { method: "POST", body }, controller.signal);
          }
        } catch (err) {
          if (controller.signal.aborted) return;
          if (err instanceof FatalStreamError) {
            if (!current(id)?.sessionId) announceCase({ kind: "remove", tempId: id });
            update(id, (t) => ({ ...t, phase: "error", error: err.message, thinkingOpen: false }));
            return;
          }
        }
        const settled = current(id);
        // Refused mid-stream (rate_limited) before a case existed: drop the optimistic case row.
        if (settled?.phase === "error" && !settled.sessionId) announceCase({ kind: "remove", tempId: id });
        if (settled?.phase !== "streaming") return;
        attempt += 1;
        if (attempt > MAX_RESUMES) {
          update(id, (t) => ({ ...t, phase: "error", error: CONNECTION_LOST, thinkingOpen: false }));
          return;
        }
      }
    },
    [stream, update],
  );

  const stop = useCallback(() => {
    abortRef.current?.abort();
    const last = turnsRef.current.at(-1);
    if (last?.phase === "streaming") {
      update(last.id, (t) => ({ ...t, phase: "done", doneStatus: t.doneStatus, thinkingOpen: false }));
    }
  }, [update]);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    turnsRef.current = [];
    setTurns([]);
  }, []);

  const toggleThinking = useCallback((id: string) => update(id, (t) => ({ ...t, thinkingOpen: !t.thinkingOpen })), [update]);

  const streaming = turns.at(-1)?.phase === "streaming";
  return { turns, ask, stop, reset, toggleThinking, state: streaming ? ("streaming" as const) : ("idle" as const) };
}
