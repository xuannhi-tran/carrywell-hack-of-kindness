import type { Candidate, Chunk } from "@/lib/protocols/types";

export function makeChunk(id: string, overrides: Partial<Chunk> = {}): Chunk {
  return {
    id,
    sectionId: `sec-${id}`,
    versionId: `ver-${id}`,
    title: `Protocol ${id}`,
    version: "1.0",
    sectionHeading: "3. Management",
    pageStart: 1,
    pageEnd: 1,
    displayMd: `text ${id}`,
    sourceText: `text ${id}`,
    contextHeader: `Protocol ${id} v1.0 › Management`,
    isTable: false,
    derived: false,
    highAlert: false,
    drugs: [],
    population: [],
    ...overrides,
  };
}

export function makeCandidate(id: string, sectionRank = 0, overrides: Partial<Chunk> = {}): Candidate {
  return { chunk: makeChunk(id, overrides), sectionRank };
}
