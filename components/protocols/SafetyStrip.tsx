import { OctagonAlert, TriangleAlert } from "lucide-react";
import type { SafetyNote, SafetySeverity } from "./safety";

const RULE: Record<SafetySeverity, string> = { danger: "border-l-danger", warning: "border-l-warning-border" };
const ICON: Record<SafetySeverity, string> = { danger: "text-danger", warning: "text-warning-icon" };

/**
 * One panel for everything the clinician must notice, most severe first. Colour lives only in
 * the left rule (the most severe note's) and the icons, so the strip reads as one unit.
 */
export function SafetyStrip({ notes, heading }: { notes: SafetyNote[]; heading?: string }) {
  if (notes.length === 0) return null;
  return (
    <div
      role="note"
      aria-label="Safety notes"
      className={`flex flex-col gap-2 rounded-lg border border-l-[3px] border-border bg-bg-surface px-4 py-3 ${RULE[notes[0].severity]}`}
    >
      {/* Indented past the icons, so the heading lines up with the text below it. */}
      {heading && <h2 className="pl-6 font-bold">{heading}</h2>}
      {notes.map((n) => {
        const Icon = n.severity === "danger" ? OctagonAlert : TriangleAlert;
        return (
          <p key={n.id} role={n.id === "high_alert" ? undefined : "status"} className="flex items-start gap-2">
            <Icon className={`mt-1 size-4 flex-none ${ICON[n.severity]}`} aria-hidden />
            {n.lead && n.text.startsWith(n.lead) ? (
              <span>
                <strong className="font-bold">{n.lead}</strong>
                {n.text.slice(n.lead.length)}
              </span>
            ) : (
              <span>{n.text}</span>
            )}
          </p>
        );
      })}
    </div>
  );
}
