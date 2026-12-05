import { History, PanelLeftOpen } from "lucide-react";

const railButton =
  "inline-flex size-11 items-center justify-center rounded-md text-brand-strong hover:bg-bg-subtle";

export function CasesRail({ count, onExpand }: { count: number; onExpand: () => void }) {
  return (
    <nav
      aria-label="Your cases"
      className="flex flex-[0_0_64px] flex-col items-center gap-2 rounded-xl border border-border bg-bg-surface py-3"
    >
      <button type="button" aria-label="Show your cases" aria-expanded={false} onClick={onExpand} className={railButton}>
        <PanelLeftOpen className="size-5" aria-hidden />
      </button>
      <button type="button" aria-label={`Your cases: ${count} saved`} onClick={onExpand} className={railButton}>
        <History className="size-5" aria-hidden />
      </button>
    </nav>
  );
}
