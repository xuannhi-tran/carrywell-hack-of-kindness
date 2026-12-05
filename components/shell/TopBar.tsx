import { BrandMark } from "./BrandMark";
import { NewCaseButton } from "./NewCaseButton";
import { ThemeSwitch } from "./ThemeSwitch";

export function TopBar({ hospitalName, userName }: { hospitalName: string; userName: string }) {
  const initials = userName
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    // Flat, on the app background: the case and the composer carry the page, not the bar.
    <header className="flex min-h-14 flex-wrap items-center gap-3 px-4 pt-2 text-text">
      <div className="flex items-center gap-2.5 font-bold">
        {/* Same 44 px column as the cases rail below, so the logo and the rail icons share a centre line. */}
        <span className="-mr-1 inline-flex w-11 flex-none justify-center text-brand">
          <BrandMark title="Carrywell" size={26} cutout="var(--color-bg-app)" />
        </span>
        <span className="text-[1.125rem]" aria-hidden>
          Carrywell
        </span>
        <span aria-hidden className="h-4 w-px bg-border-strong" />
        <span className="text-[0.875rem] font-normal text-text-muted">{hospitalName}</span>
      </div>
      <span className="ml-auto inline-flex items-center gap-2 text-[0.875rem] text-text-secondary">
        <span aria-hidden className="inline-flex size-[30px] items-center justify-center rounded-full bg-question text-[0.75rem] font-bold text-brand-strong">
          {initials}
        </span>
        {userName}
      </span>
      <ThemeSwitch />
      <NewCaseButton />
    </header>
  );
}
