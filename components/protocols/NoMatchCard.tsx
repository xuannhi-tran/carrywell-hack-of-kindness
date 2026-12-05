import { ChevronRight } from "lucide-react";
import { COPY } from "@/lib/copy";

export function NoMatchCard({
  closest,
  protocolCount,
  onOpen,
}: {
  closest: { version_id: string; title: string; version: string }[];
  protocolCount: number | null;
  onOpen: (d: { version_id: string; title: string; version: string }) => void;
}) {
  return (
    <div className="flex max-w-[600px] flex-col gap-3">
      <h2 className="text-[1.375rem] leading-tight font-bold">{COPY.noMatchHeading}</h2>
      <p className="text-text-secondary">{COPY.noMatchBody(protocolCount)}</p>
      {closest.length > 0 && (
        <>
          <p className="text-[0.8125rem] text-text-muted">The closest protocols, in case one helps:</p>
          <ul className="flex flex-col overflow-hidden rounded-lg border border-border">
            {closest.map((d, i) => (
              <li key={`${d.version_id}-${i}`} className="border-b border-border last:border-b-0">
                <button type="button" onClick={() => onOpen(d)} className="flex min-h-14 w-full items-center gap-3 bg-bg-surface px-3.5 py-2 text-left transition-colors hover:bg-hover">
                  <span className="flex-1">{d.title}</span>
                  <span className="text-[0.8125rem] text-text-muted">v{d.version}</span>
                  <ChevronRight className="size-4 text-text-muted" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
