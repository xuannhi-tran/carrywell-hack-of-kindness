// Pre-answer conflict check (spec §8.8): two current protocols, for overlapping
// patient groups, give different amounts (same unit) of the same drug.
import { extractQuantities } from "@/lib/safety/numbers";
import type { Chunk } from "./types";

function groupsOverlap(a: Chunk, b: Chunk): boolean {
  if (a.population.length === 0 || b.population.length === 0) return true;
  return a.population.some((p) => b.population.includes(p));
}

/** unit → set of values, per chunk. */
function amounts(c: Chunk): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>();
  for (const q of extractQuantities(c.sourceText)) {
    if (!m.has(q.unit)) m.set(q.unit, new Set());
    m.get(q.unit)!.add(q.value);
  }
  return m;
}

function differ(a: Map<string, Set<string>>, b: Map<string, Set<string>>): boolean {
  for (const [unit, values] of a) {
    const other = b.get(unit);
    if (!other) continue;
    if (values.size !== other.size || [...values].some((v) => !other.has(v))) return true;
  }
  return false;
}

export function detectPossibleConflict(chunks: Chunk[]): boolean {
  for (let i = 0; i < chunks.length; i++) {
    for (let j = i + 1; j < chunks.length; j++) {
      const a = chunks[i];
      const b = chunks[j];
      if (a.versionId === b.versionId || !groupsOverlap(a, b)) continue;
      if (!a.drugs.some((d) => b.drugs.includes(d))) continue;
      if (differ(amounts(a), amounts(b))) return true;
    }
  }
  return false;
}
