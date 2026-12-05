// pnpm ingest [id ...] — loads data/protocols/manifest.json into the database (and storage).
import { env } from "@/lib/config/env";
import { sql } from "@/lib/db/client";
import { runIngest } from "@/lib/ingest/run";

async function main() {
  const ids = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const summary = await runIngest({ storage: env().STORAGE_MODE, ids });
  console.log(JSON.stringify(summary));
}

void main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => sql.end());
