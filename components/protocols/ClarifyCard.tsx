"use client";

import { useState } from "react";
import { COPY } from "@/lib/copy";

/** Asks which medicine an abbreviation means. One choice only: the card locks once picked. */
export function ClarifyCard({ term, options, onPick, disabled }: { term: string; options: string[]; onPick: (choice: string) => void; disabled?: boolean }) {
  const [picked, setPicked] = useState<string | null>(null);
  const locked = disabled || picked !== null;
  const pick = (o: string) => {
    if (locked) return;
    setPicked(o);
    onPick(o);
  };
  return (
    <div className="flex max-w-[600px] flex-col gap-3">
      <h2 className="text-[1.375rem] leading-tight font-bold">{COPY.clarifyHeading(term)}</h2>
      <div className="flex flex-wrap gap-2.5">
        {options.map((o) => {
          const chosen = picked === o;
          return (
            <button
              key={o}
              type="button"
              disabled={locked}
              aria-pressed={chosen}
              onClick={() => pick(o)}
              className={`flex min-h-16 flex-[1_1_220px] flex-col items-start rounded-lg border-[1.5px] border-brand px-4 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand enabled:cursor-pointer enabled:hover:border-brand-strong enabled:hover:bg-hover ${
                chosen ? "bg-question" : "bg-bg-surface disabled:opacity-60"
              }`}
            >
              <b className="text-[1.0625rem] text-brand-strong">{o}</b>
              <span className="text-[0.8125rem] text-text-muted">{chosen ? "Your choice" : `Search the protocols for ${o}`}</span>
            </button>
          );
        })}
      </div>
      <p className="text-[0.8125rem] text-text-muted">{COPY.clarifyFooter}</p>
    </div>
  );
}
