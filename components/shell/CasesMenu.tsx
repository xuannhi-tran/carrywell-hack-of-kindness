import { PanelLeftClose, Trash2 } from "lucide-react";
import type { CaseSummary } from "@/lib/cases/repo";
import { NewCaseButton } from "./NewCaseButton";

/** A case row; `asking` while its first answer is still on the way (shown before the server confirms). */
export type CaseRow = CaseSummary & { asking?: boolean };

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_DAYS = 7;

function groupOf(iso: string, now: Date): "Today" | "Earlier this week" | "Earlier" {
  const d = new Date(iso);
  if (d.toDateString() === now.toDateString()) return "Today";
  return now.getTime() - d.getTime() < WEEK_DAYS * DAY_MS ? "Earlier this week" : "Earlier";
}

function when(iso: string, now: Date): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString("en-AU", { hour: "2-digit", minute: "2-digit", hour12: false });
  if (d.toDateString() === now.toDateString()) return time;
  return `${d.toLocaleDateString("en-AU", { weekday: "short" })} ${time}`;
}

const plural = (n: number) => `${n} question${n === 1 ? "" : "s"}`;

export function CasesMenu({
  cases,
  activeId,
  onCollapse,
  onOpen,
  onDelete,
  onClearAll,
}: {
  cases: CaseRow[] | null;
  activeId: string | null;
  onCollapse: () => void;
  onOpen: (id: string) => void;
  onDelete: (c: CaseRow) => void;
  onClearAll: () => void;
}) {
  const now = new Date();
  const groups: { name: string; items: CaseRow[] }[] = [];
  for (const c of cases ?? []) {
    const name = groupOf(c.lastActiveAt, now);
    const g = groups.find((x) => x.name === name);
    if (g) g.items.push(c);
    else groups.push({ name, items: [c] });
  }

  return (
    <nav
      aria-label="Your cases"
      className="flex min-h-0 min-w-[220px] flex-[0_1_260px] flex-col rounded-2xl bg-bg-sidebar p-2"
    >
      <div className="flex items-center justify-between pr-0 pl-2 text-base font-bold">
        <span>Your cases</span>
        <button
          type="button"
          aria-label="Hide your cases"
          aria-expanded
          onClick={onCollapse}
          className="inline-flex size-11 items-center justify-center rounded-md text-brand-strong transition-colors hover:bg-hover"
        >
          <PanelLeftClose className="size-5" aria-hidden />
        </button>
      </div>
      <div className="pt-1">
        <NewCaseButton variant="menu" />
      </div>
      <div className="min-h-0 flex-1 overflow-auto pb-2" aria-busy={cases === null}>
        {cases === null && (
          <div className="space-y-2 px-2 pt-3" aria-hidden>
            <div className="skeleton h-10" />
            <div className="skeleton h-10" />
          </div>
        )}
        {cases?.length === 0 && <p className="px-2 pt-3 text-[0.8125rem] text-text-muted">No cases yet.</p>}
        {groups.map((g) => (
          <div key={g.name}>
            <div className="px-2 pt-3 pb-1 text-[0.8125rem] text-text-muted">{g.name}</div>
            <ul>
              {g.items.map((c) => {
                const on = c.id === activeId;
                return (
                  <li key={c.id} className={`group flex items-center gap-1 rounded-md ${on ? "bg-question" : ""}`}>
                    <button
                      type="button"
                      aria-current={on ? "true" : undefined}
                      aria-disabled={c.asking || undefined}
                      onClick={() => !c.asking && onOpen(c.id)}
                      className="flex min-h-12 min-w-0 flex-1 flex-col items-start rounded-md px-2 py-1.5 text-left transition-colors hover:bg-hover"
                    >
                      <span className="max-w-full truncate text-[0.875rem]">{c.title}</span>
                      <span className="text-[0.75rem] text-text-muted">
                        {c.asking ? "Asking…" : `${when(c.lastActiveAt, now)} · ${plural(c.questionCount)}`}
                      </span>
                    </button>
                    {!c.asking && <button
                      type="button"
                      aria-label={`Delete case: ${c.title}`}
                      onClick={() => onDelete(c)}
                      className="inline-flex size-11 flex-none items-center justify-center rounded-md text-text-muted opacity-0 transition-[opacity,color,background-color] group-hover:opacity-100 hover:bg-high-alert-bg hover:text-danger focus-visible:opacity-100 pointer-coarse:opacity-100"
                    >
                      <Trash2 className="size-[18px]" aria-hidden />
                    </button>}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      {cases && cases.length > 0 && (
        <div className="border-t border-border pt-2">
          <button
            type="button"
            onClick={onClearAll}
            className="min-h-11 w-full rounded-md px-2 text-left text-[0.875rem] text-text-muted transition-colors hover:bg-high-alert-bg hover:text-danger"
          >
            Clear all history
          </button>
        </div>
      )}
    </nav>
  );
}
