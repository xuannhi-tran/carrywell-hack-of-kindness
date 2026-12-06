import { COPY } from "@/lib/copy";

export type SafetySeverity = "danger" | "warning";

export interface SafetyNote {
  id: "high_alert" | "dropped" | "conflict" | "backup_checker";
  severity: SafetySeverity;
  text: string;
  /** Words at the start of `text` shown in bold, so the warning reads first. */
  lead?: string;
}

/** "an 18 kg child" → "18 kg"; otherwise "your patient". */
export function weightFrom(question: string): string {
  const m = question.match(/(\d+(?:\.\d+)?)\s?kg\b/i);
  return m ? `${m[1]} kg` : "your patient";
}

/** Everything a clinician must notice about one answer, most severe first. */
export function safetyNotes({
  question,
  hasHighAlert,
  dropped,
  backupChecker = false,
}: {
  question: string;
  hasHighAlert: boolean;
  dropped: number;
  backupChecker?: boolean;
}): SafetyNote[] {
  const notes: SafetyNote[] = [];
  if (hasHighAlert) notes.push({ id: "high_alert", severity: "danger", lead: COPY.highAlertLead, text: `${COPY.highAlertLead} ${COPY.highAlertRule(weightFrom(question))}` });
  if (dropped > 0) notes.push({ id: "dropped", severity: "warning", text: COPY.dropped });
  if (backupChecker) notes.push({ id: "backup_checker", severity: "warning", text: COPY.backupChecker });
  return notes;
}
