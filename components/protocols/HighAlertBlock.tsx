import { TriangleAlert } from "lucide-react";
import { COPY } from "@/lib/copy";

/** Parses a markdown pipe table into rows of plain-text cells (never rendered as HTML). */
export function parseMarkdownTable(md: string): { head: string[]; rows: string[][] } {
  const lines = md.split("\n").map((l) => l.trim()).filter((l) => l.startsWith("|"));
  const cells = (l: string) => l.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
  const isRule = (l: string) => /^\|?\s*:?-{2,}/.test(l.replace(/\|/g, "|"));
  const [head, ...rest] = lines;
  return { head: head ? cells(head) : [], rows: rest.filter((l) => !isRule(l)).map(cells) };
}

/** "an 18 kg child" → "18 kg"; otherwise "your patient". */
export function weightFrom(question: string): string {
  const m = question.match(/(\d+(?:\.\d+)?)\s?kg\b/i);
  return m ? `${m[1]} kg` : "your patient";
}

export function HighAlertBlock({ question, tables }: { question: string; tables: { chunk_id: string; markdown: string }[] }) {
  return (
    <div className="flex flex-col gap-2.5">
      <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-high-alert-bg px-3 py-1 text-[0.8125rem] font-bold text-high-alert-text">
        <TriangleAlert className="size-4" aria-hidden />
        {COPY.highAlertBadge}
      </span>
      <p className="rounded-lg border-[1.5px] border-brand bg-bg-subtle px-3.5 py-3">{COPY.highAlertRule(weightFrom(question))}</p>
      {tables.map((t) => {
        const { head, rows } = parseMarkdownTable(t.markdown);
        return (
          <div key={t.chunk_id} className="overflow-hidden rounded-lg border border-border">
            <table className="w-full border-collapse text-[0.875rem] tabular-nums">
              <caption className="bg-bg-subtle px-3 py-1.5 text-left text-[0.75rem] text-text-muted">From the protocol (unchanged)</caption>
              <thead>
                <tr>{head.map((h, i) => <th key={i} scope="col" className="border-b border-border px-3 py-2 text-left font-bold">{h}</th>)}</tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="border-b border-border last:border-b-0">
                    {r.map((c, j) => (j === 0
                      ? <th key={j} scope="row" className="px-3 py-2 text-left font-normal">{c}</th>
                      : <td key={j} className="px-3 py-2">{c}</td>))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}
