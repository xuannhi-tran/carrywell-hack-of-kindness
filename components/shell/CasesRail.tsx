import { History, PanelLeftOpen } from "lucide-react";
import { NewCaseButton } from "./NewCaseButton";

const railButton =
  "inline-flex size-11 items-center justify-center rounded-md text-brand-strong transition-colors hover:bg-hover";

export function CasesRail({ count, onExpand }: { count: number; onExpand: () => void }) {
  return (
    <nav
      aria-label="Your cases"
      className="flex flex-[0_0_52px] flex-col items-center gap-2 py-1"
    >
      <button type="button" aria-label="Show your cases" aria-expanded={false} onClick={onExpand} className={railButton}>
        <PanelLeftOpen className="size-5" aria-hidden />
      </button>
      <NewCaseButton variant="rail" />
      <button type="button" aria-label={`Your cases: ${count} saved`} onClick={onExpand} className={railButton}>
        <History className="size-5" aria-hidden />
      </button>
    </nav>
  );
}
