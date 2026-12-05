// Optimistic case history: the ask hook announces a question the moment it is sent,
// and "Your cases" shows it before the server has answered (or even created the case).

export const OPTIMISTIC_CASE_EVENT = "cw:case-optimistic";

export type OptimisticCaseAction =
  | { kind: "add"; tempId: string; title: string; at: string } // first question of a new case
  | { kind: "resolve"; tempId: string; sessionId: string } // the server created the case
  | { kind: "touch"; sessionId: string; at: string } // a follow-up in an existing case
  | { kind: "remove"; tempId: string }; // the question was rejected before a case existed

export interface OptimisticCase {
  tempId: string;
  sessionId?: string;
  title: string;
  at: string;
  /** True until the answer finishes and the server list includes the case. */
  asking: boolean;
}

/** Server titles are the first question, scrubbed and cut to 80 characters. */
export const TITLE_MAX = 80;

export function announceCase(action: OptimisticCaseAction): void {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(OPTIMISTIC_CASE_EVENT, { detail: action }));
}
