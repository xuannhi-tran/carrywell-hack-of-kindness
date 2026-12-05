"use client";

import { useState } from "react";
import { COPY } from "@/lib/copy";
import { POPULATION_LABELS, POPULATIONS, type Interpretation, type Override, type Population } from "@/lib/protocols/types";

const PATIENT: Record<Population, string> = {
  adult: "adult patient",
  paediatric: "child",
  obstetric: "pregnant patient",
  neonatal: "newborn",
};

/** "Read as: … · adult patient" with Change: re-asks with a different reading or patient group. */
export function ReadAs({ interpretation, onChange }: { interpretation: Interpretation; onChange: (o: Override) => void }) {
  const [open, setOpen] = useState(false);
  const parts = [
    ...interpretation.expansions.map((e) => `${e.term} → ${e.read_as}`),
    ...(interpretation.population ? [PATIENT[interpretation.population]] : []),
  ];
  if (parts.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-[0.8125rem] text-text-secondary">
      <span>
        {COPY.readAsPrefix}{" "}
        {parts.map((p, i) => (
          <span key={p}>
            {i > 0 && " · "}
            <b className="font-bold text-text">{p}</b>
          </span>
        ))}
      </span>
      <span className="relative">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="min-h-8 rounded-sm border border-border-strong bg-bg-surface px-2.5 text-[0.8125rem] font-bold text-brand-strong"
        >
          Change
        </button>
        {open && (
          <span role="menu" className="absolute top-9 left-0 z-10 flex min-w-48 flex-col rounded-md border border-border bg-bg-surface p-1 shadow-paper">
            {interpretation.expansions.flatMap((e) =>
              e.alternatives.map((alt) => (
                <button key={`${e.term}-${alt}`} role="menuitem" type="button" className="min-h-10 rounded-sm px-3 text-left transition-colors hover:bg-hover"
                  onClick={() => { setOpen(false); onChange({ term: e.term, choice: alt }); }}>
                  {`${e.term} → ${alt}`}
                </button>
              )),
            )}
            {POPULATIONS.filter((p) => p !== interpretation.population).map((p) => (
              <button key={p} role="menuitem" type="button" className="min-h-10 rounded-sm px-3 text-left transition-colors hover:bg-hover"
                onClick={() => { setOpen(false); onChange({ population: p }); }}>
                {POPULATION_LABELS[p]}
              </button>
            ))}
          </span>
        )}
      </span>
    </div>
  );
}
