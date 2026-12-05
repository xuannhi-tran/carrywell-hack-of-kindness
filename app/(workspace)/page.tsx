import { Suspense } from "react";
import { Workspace } from "@/components/protocols/Workspace";
import { appConfig } from "@/lib/config/config";
import { sql } from "@/lib/db/client";

export const dynamic = "force-dynamic";

async function currentProtocolCount(): Promise<number> {
  const [row] = await sql<{ n: number }[]>`select count(*)::int as n from document_versions where status = 'current'`;
  return row?.n ?? 0;
}

export default async function WorkspacePage() {
  const cfg = appConfig();
  return (
    <Suspense>
      <Workspace protocolCount={await currentProtocolCount()} maxChars={cfg.limits.question_max_chars} skeletonDelayMs={cfg.skeleton.show_after_ms} />
    </Suspense>
  );
}
