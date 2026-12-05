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
    <header className="on-brand flex min-h-[60px] flex-wrap items-center gap-4 bg-top-bar px-6 py-2.5 text-white">
      <div className="flex items-center gap-2.5 font-bold">
        <BrandMark title="Carrywell" />
        <span className="text-[1.1875rem]" aria-hidden>
          Carrywell
        </span>
        <span aria-hidden className="h-5 w-px bg-white/45" />
        <span className="font-normal opacity-90">{hospitalName}</span>
      </div>
      <span className="ml-auto inline-flex items-center gap-2 text-[0.875rem]">
        <span aria-hidden className="inline-flex size-[30px] items-center justify-center rounded-full bg-white text-[0.8125rem] font-bold text-bar-ink">
          {initials}
        </span>
        {userName}
      </span>
      <ThemeSwitch />
      <NewCaseButton />
    </header>
  );
}
