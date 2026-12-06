import { Check, ChevronDown, Sparkles } from "lucide-react";
import { COPY } from "@/lib/copy";

export function ThinkingPanel({
  live,
  open,
  seconds,
  stages,
  thinking,
  onToggle,
}: {
  live: boolean;
  open: boolean;
  seconds?: number;
  stages: { summary: string }[];
  thinking: string;
  onToggle: () => void;
}) {
  if (!live && !open) {
    return (
      <button
        type="button"
        aria-expanded={false}
        onClick={onToggle}
        className="inline-flex min-h-8 items-center gap-1 rounded-full border border-border px-3 text-[0.8125rem] text-text-muted transition-colors hover:border-border-strong hover:text-text"
      >
        <Sparkles className="size-3.5" aria-hidden />
        {COPY.thinkingChip(seconds ?? 1)}
        <ChevronDown className="size-3.5" aria-hidden />
      </button>
    );
  }
  return (
    <div className="w-full basis-full rounded-lg border border-border bg-bg-subtle text-[0.8125rem] text-text-muted">
      <button type="button" aria-expanded onClick={onToggle} className="flex min-h-11 w-full items-center gap-2 px-3 text-left">
        <Sparkles className="size-4" aria-hidden />
        <span className="flex-1 font-bold">{live ? COPY.thinkingLive : COPY.thinkingDone}</span>
        <ChevronDown className="size-4 rotate-180" aria-hidden />
      </button>
      <div tabIndex={0} className="flex max-h-40 flex-col gap-1.5 overflow-auto border-t border-border px-3 pt-2.5 pb-2.5" aria-live="polite">
        {stages.map((s, i) => (
          <p key={i} className="flex items-start gap-1.5 text-text-secondary">
            <Check className="mt-[3px] size-3.5 flex-none text-status-current-text" aria-hidden />
            {s.summary}
          </p>
        ))}
        {thinking && (
          <>
            <p className="mt-1 border-t border-dashed border-border-strong pt-2 text-[0.75rem]">{COPY.thinkingDivider}</p>
            <p className="leading-[1.55] whitespace-pre-wrap text-text-thinking">{thinking}</p>
          </>
        )}
      </div>
    </div>
  );
}
