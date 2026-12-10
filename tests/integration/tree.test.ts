import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { sql } from "@/lib/db/client";
import { loadTreeSections } from "@/lib/protocols/tree";
import { axis, resetCorpus, seedChunk } from "../helpers/corpus";

afterAll(async () => {
  await resetCorpus(); // db.test.ts expects corpus_version 1 and may run after this file
  await sql.end();
});
beforeEach(async () => {
  await resetCorpus();
});

const bumpCorpus = () => sql`update corpus_state set corpus_version = corpus_version + 1, updated_at = clock_timestamp() where id = 1`;

describe("loadTreeSections", () => {
  it("lists current versions only, never superseded or quarantined ones", async () => {
    await seedChunk({ docNumber: "A", title: "Anaphylaxis (Adult)", version: "3.2", text: "current", embedding: axis(1) });
    await seedChunk({ docNumber: "A", title: "Anaphylaxis (Adult)", version: "3.1", status: "superseded", text: "old", embedding: axis(1) });
    await seedChunk({ docNumber: "Q", title: "Asthma (Paediatric)", status: "quarantined", text: "poisoned", embedding: axis(1) });
    await bumpCorpus();
    const tree = await loadTreeSections();
    expect(tree.map((s) => `${s.title} v${s.version}`)).toEqual(["Anaphylaxis (Adult) v3.2"]);
  });

  it("orders by protocol title, assigns refs in that order, and carries summary and population", async () => {
    await seedChunk({ docNumber: "Z", title: "Snakebite", text: "z", summary: "Antivenom indications", population: ["paediatric"], embedding: axis(1) });
    await seedChunk({ docNumber: "B", title: "Anaphylaxis", text: "b", embedding: axis(1) });
    await bumpCorpus();
    const tree = await loadTreeSections();
    expect(tree.map((s) => [s.ref, s.title])).toEqual([
      ["S1", "Anaphylaxis"],
      ["S2", "Snakebite"],
    ]);
    expect(tree[1]).toMatchObject({ summary: "Antivenom indications", population: ["paediatric"], headingPath: "3. Management" });
  });

  it("derives the table, high-alert and flowchart flags from the section's chunks", async () => {
    await seedChunk({ docNumber: "D", title: "DKA", text: "rates", isTable: true, highAlert: true, derived: true, embedding: axis(1) });
    await seedChunk({ docNumber: "E", title: "Exposure", text: "plain", embedding: axis(1) });
    await bumpCorpus();
    const [dka, plain] = await loadTreeSections();
    expect(dka).toMatchObject({ table: true, highAlert: true, flowchart: true });
    expect(plain).toMatchObject({ table: false, highAlert: false, flowchart: false });
  });

  it("drops a version superseded after the tree was cached, once the corpus version moves", async () => {
    const { versionId } = await seedChunk({ docNumber: "A", title: "Anaphylaxis", text: "x", embedding: axis(1) });
    await bumpCorpus();
    expect(await loadTreeSections()).toHaveLength(1);
    await sql`update document_versions set status = 'superseded' where id = ${versionId}`;
    await bumpCorpus();
    expect(await loadTreeSections()).toHaveLength(0);
  });
});
