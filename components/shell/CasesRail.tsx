import { PanelLeftOpen } from "lucide-react";
import { Tip } from "@/components/ui/tooltip";
import { NewCaseButton } from "./NewCaseButton";

const railButton =
  "inline-flex size-11 items-center justify-center rounded-md text-brand-strong transition-colors hover:bg-hover";

/** The folded cases menu: show the cases, or start a new one. */
export function CasesRail({ onExpand }: { onExpand: () => void }) {
  return (
    <nav aria-label="Your cases" className="flex flex-[0_0_44px] flex-col items-center gap-2 py-1">
      <Tip label="Show your cases">
        <button type="button" aria-label="Show your cases" aria-expanded={false} onClick={onExpand} className={railButton}>
          <PanelLeftOpen className="size-5" aria-hidden />
        </button>
      </Tip>
      <Tip label="New case">
        <NewCaseButton variant="rail" />
      </Tip>
    </nav>
  );
}
