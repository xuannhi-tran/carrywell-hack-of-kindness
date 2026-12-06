import { Suspense } from "react";
import { CasesNav } from "@/components/shell/CasesNav";
import { SkipLink } from "@/components/shell/SkipLink";
import { TopBar } from "@/components/shell/TopBar";
import { Toaster } from "@/components/ui/sonner";
import { env } from "@/lib/config/env";
import { DEMO_USER_NAME } from "@/lib/db/schema";

export const dynamic = "force-dynamic";

export default function WorkspaceLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex h-dvh min-h-[600px] flex-col bg-bg-app text-[0.9375rem] leading-normal text-text">
      <SkipLink />
      <TopBar hospitalName={env().HOSPITAL_NAME} userName={DEMO_USER_NAME} />
      <main className="flex min-h-0 flex-1 gap-6 px-6 pt-2 pb-6">
        <Suspense fallback={<div className="flex-[0_0_44px]" aria-hidden />}>
          <CasesNav />
        </Suspense>
        {children}
      </main>
      <Toaster position="bottom-center" />
    </div>
  );
}
