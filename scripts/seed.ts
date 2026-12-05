// pnpm db:seed — demo user, glossary and corpus_state. Idempotent.
import { pathToFileURL } from "node:url";
import { sql as dsql } from "drizzle-orm";
import { db, sql } from "@/lib/db/client";
import { corpusState, DEMO_USER_NAME, glossary } from "@/lib/db/schema";
import { readGlossaryFile } from "@/lib/protocols/glossaryFile";

export async function seed(): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(dsql`
      insert into users (display_name)
      select ${DEMO_USER_NAME} where not exists (select 1 from users where display_name = ${DEMO_USER_NAME})`);

    for (const e of readGlossaryFile()) {
      const row = {
        term: e.term,
        kind: e.kind,
        expansions: e.expansions,
        isDangerousAmbiguous: e.isDangerousAmbiguous,
        isHighAlertDrug: e.isHighAlertDrug,
        source: e.source,
      };
      await tx.insert(glossary).values(row).onConflictDoUpdate({ target: glossary.term, set: row });
    }

    await tx.insert(corpusState).values({ id: 1 }).onConflictDoNothing();
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seed()
    .then(() => console.log("seed: done"))
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    })
    .finally(() => sql.end());
}
