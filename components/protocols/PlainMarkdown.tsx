import { markdownBlocks } from "./markdownBlocks";

/** A protocol passage's markdown rendered as text nodes only (headings, paragraphs, lists, tables); never HTML. */
export function PlainMarkdown({ md }: { md: string }) {
  return (
    <div className="flex flex-col gap-2 text-[0.9375rem] text-text-secondary">
      {markdownBlocks(md).map((b, i) => {
        switch (b.kind) {
          case "heading":
            return <p key={i} className="font-bold text-text">{b.text}</p>;
          case "paragraph":
            return <p key={i} className="text-pretty tabular-nums">{b.text}</p>;
          case "list":
            return (
              <ul key={i} className="flex list-disc flex-col gap-1 pl-5">
                {b.items.map((item, j) => <li key={j}>{item}</li>)}
              </ul>
            );
          case "table":
            return (
              <div key={i} className="overflow-x-auto rounded-md border border-border">
                <table className="w-full border-collapse text-[0.8125rem] tabular-nums">
                  <thead>
                    <tr>{b.head.map((h, j) => <th key={j} scope="col" className="border-b border-border bg-bg-subtle px-2 py-1 text-left font-bold text-text">{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, j) => (
                      <tr key={j} className="border-b border-border last:border-b-0">
                        {r.map((c, k) => <td key={k} className="px-2 py-1 align-top">{c}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
        }
      })}
    </div>
  );
}
