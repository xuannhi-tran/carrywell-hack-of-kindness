import { COPY } from "@/lib/copy";

export function ClarifyCard({ term, options, onPick, disabled }: { term: string; options: string[]; onPick: (choice: string) => void; disabled?: boolean }) {
  return (
    <div className="flex max-w-[600px] flex-col gap-3">
      <h2 className="text-[1.375rem] leading-tight font-bold">{COPY.clarifyHeading(term)}</h2>
      <div className="flex flex-wrap gap-2.5">
        {options.map((o) => (
          <button key={o} type="button" disabled={disabled} onClick={() => onPick(o)}
            className="flex min-h-16 flex-[1_1_220px] flex-col items-start rounded-lg border-[1.5px] border-brand bg-bg-surface px-4 py-3 text-left disabled:opacity-60">
            <b className="text-[1.0625rem] text-brand-strong">{o}</b>
            <span className="text-[0.8125rem] text-text-muted">{`Search the protocols for ${o}`}</span>
          </button>
        ))}
      </div>
      <p className="text-[0.8125rem] text-text-muted">{COPY.clarifyFooter}</p>
    </div>
  );
}
