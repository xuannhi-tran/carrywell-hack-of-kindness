import { COPY } from "@/lib/copy";
import type { Population } from "@/lib/protocols/types";

export function RefineChips({ options, onPick }: { options: { population: Population; label: string }[]; onPick: (p: Population) => void }) {
  if (options.length === 0) return null;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2 text-[0.8125rem] text-text-muted">
      <span>{COPY.refinePrefix}</span>
      {options.map((o) => (
        <button key={o.population} type="button" onClick={() => onPick(o.population)}
          className="min-h-9 rounded-full border-[1.5px] border-brand bg-bg-surface px-3.5 text-[0.875rem] font-bold text-brand-strong">
          {o.label}
        </button>
      ))}
    </div>
  );
}
