// Shared types for the protocol pipeline (spec §8, §9).
import type { AppConfig } from "@/lib/config/config";
import type { traced } from "@/lib/tracing/langsmith";
import type { AnswerSentenceLike } from "@/lib/safety/verify";
import type { GlossaryMatch } from "./glossary";

export type { GlossaryMatch };

export const POPULATIONS = ["adult", "paediatric", "obstetric", "neonatal"] as const;
export type Population = (typeof POPULATIONS)[number];

export const POPULATION_LABELS: Record<Population, string> = {
  adult: "Adult",
  paediatric: "Child",
  obstetric: "Pregnancy",
  neonatal: "Newborn",
};

/** A retrievable passage, joined with its document version for display. */
export interface Chunk {
  id: string;
  sectionId: string;
  versionId: string;
  title: string;
  version: string;
  sectionHeading: string;
  pageStart: number;
  pageEnd: number;
  displayMd: string;
  sourceText: string;
  contextHeader: string;
  isTable: boolean;
  derived: boolean;
  highAlert: boolean;
  drugs: string[];
  population: Population[];
}

/** A retrieved chunk and the rank of the section it came from (0 = best). */
export interface Candidate {
  chunk: Chunk;
  sectionRank: number;
}

export interface Ranked extends Candidate {
  /** Jev's relevance for the chunk's section; null when Jev was unavailable and picker order was trusted. */
  relevance: number | null;
}

export interface Citation {
  chunk_id: string;
  version_id: string;
  title: string;
  version: string;
  page_no: number;
  quote: string;
  /** From a flowchart page: label it, never treat it as word-for-word. */
  derived?: boolean;
}

/** One sentence of the model's structured answer (spec §8.6). */
export interface AnswerSentence extends AnswerSentenceLike {
  text: string;
  citations: { chunk_id: string; quote: string }[];
}

/** A sentence that passed verification, with display-ready citations. */
export interface VerifiedSentence {
  text: string;
  citations: Citation[];
}

export type AnswerStatus = "answered" | "not_covered" | "conflict";

export interface AnswerDraft {
  status: AnswerStatus;
  sentences: AnswerSentence[];
  show_full_table_chunk_ids: string[];
}

/** What is remembered from a turn: only verified text (spec §8.9, §8.12). */
export interface TurnMemory {
  question: string;
  standalone: string;
  sentences: string[];
  citedSectionIds: string[];
}

export interface Override {
  term?: string;
  choice?: string;
  population?: Population;
}

export interface Clarification {
  term: string;
  choice: string;
}

export interface Passage {
  chunk_id: string;
  version_id: string;
  title: string;
  version: string;
  page_start: number;
  page_end: number;
  source_text: string;
  display_md: string;
  derived: boolean;
}

export type StageName = "rewrite" | "retrieve" | "rerank" | "answerable" | "answer";

export type DoneStatus =
  | "answered"
  | "not_covered"
  | "no_match"
  | "conflict"
  | "unverified"
  | "fallback"
  | "clarification_needed"
  | "documents"
  | "out_of_scope";

export interface Interpretation {
  expansions: { term: string; read_as: string; alternatives: string[] }[];
  population: Population | null;
  population_was_stated: boolean;
}

export type PipelineEvent =
  | { type: "started"; data: { query_id: string; session_id: string; clarification?: { term: string; choice: string } } }
  | { type: "stage"; data: { name: StageName; ms: number; summary: string } }
  | { type: "thinking"; data: { delta: string } }
  | { type: "clarification_needed"; data: { term: string; options: string[] } }
  | { type: "interpretation"; data: Interpretation }
  | { type: "refine_options"; data: { options: { population: Population; label: string; version_ids: string[] }[] } }
  | { type: "no_match"; data: { closest: { version_id: string; title: string; version: string }[] } }
  | { type: "sentence"; data: { text: string; citations: Citation[] } }
  | { type: "unverified_sentence_dropped"; data: { index: number } }
  | { type: "full_table"; data: { chunk_id: string; version_id: string; page_no: number; markdown: string } }
  | { type: "conflict"; data: { passages: Passage[] } }
  | { type: "retract"; data: Record<string, never> }
  | { type: "documents"; data: { documents: { version_id: string; title: string; version: string; page_no?: number }[] } }
  | { type: "out_of_scope"; data: { message: string } }
  | { type: "unverified"; data: { passages: Passage[] } }
  | { type: "fallback"; data: { passages: Passage[]; reason: string } }
  | { type: "notice"; data: { kind: "backup_checker" } }
  | { type: "done"; data: { query_id: string; status: DoneStatus } };

export type PipelineEventType = PipelineEvent["type"];

export type Tracer = typeof traced;

export interface Ctx {
  cfg: AppConfig;
  emit(e: PipelineEvent): Promise<void>;
  trace: Tracer;
  now(): Date;
}

export function toPassage(c: Chunk): Passage {
  return {
    chunk_id: c.id,
    version_id: c.versionId,
    title: c.title,
    version: c.version,
    page_start: c.pageStart,
    page_end: c.pageEnd,
    source_text: c.sourceText,
    display_md: c.displayMd,
    derived: c.derived,
  };
}
