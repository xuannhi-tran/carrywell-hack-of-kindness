/** Parses a markdown pipe table into rows of plain-text cells (never rendered as HTML). */
export function parseMarkdownTable(md: string): { head: string[]; rows: string[][] } {
  const lines = md.split("\n").map((l) => l.trim()).filter((l) => l.startsWith("|"));
  const cells = (l: string) => l.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
  const isRule = (l: string) => /^\|?\s*:?-{2,}/.test(l.replace(/\|/g, "|"));
  const [head, ...rest] = lines;
  return { head: head ? cells(head) : [], rows: rest.filter((l) => !isRule(l)).map(cells) };
}

/** The protocol's own dosing tables, unchanged (shown in full for high-alert medicines). */
export function ProtocolTables({ tables }: { tables: { chunk_id: string; markdown: string }[] }) {
  if (tables.length === 0) return null;
  return (
    <div className="flex flex-col gap-4">
      {tables.map((t) => {
        const { head, rows } = parseMarkdownTable(t.markdown);
        return (
          <div key={t.chunk_id} className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full border-collapse text-[0.875rem] tabular-nums">
              <caption className="bg-bg-subtle px-3 py-2 text-left text-[0.75rem] text-text-muted">From the protocol (unchanged)</caption>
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
