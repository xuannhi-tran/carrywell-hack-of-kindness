// Turns the rewrite call's section picks into tree sections (spec 2026-12-11 §5.3). The model only
// ever names refs from the tree it was shown (or a heading only one section has); anything else is dropped here.
import type { Rewrite } from "./rewrite";
import type { RenderedTree, TreeSection } from "./tree";
import { POPULATIONS, POPULATION_LABELS, type Population } from "./types";

export interface PickedRef {
  section: TreeSection;
  reason: string;
}

export interface RefineOption {
  population: Population;
  label: string;
  versionIds: string[];
}

export function pickSections(
  rw: Rewrite,
  tree: RenderedTree,
  maxSections: number,
  answered: Population,
): { picked: PickedRef[]; refineOptions: RefineOption[] } {
  const picked: PickedRef[] = [];
  for (const { ref, reason } of rw.sections) {
    const section = resolveRef(tree, ref);
    if (!section || picked.some((p) => p.section.ref === section.ref)) continue;
    picked.push({ section, reason });
    if (picked.length === maxSections) break;
  }

  // "Also covered for": only protocols written for that other group.
  const byPopulation = new Map<Population, Set<string>>();
  for (const g of rw.other_groups) {
    if (g.population === answered) continue;
    for (const ref of g.refs) {
      const s = tree.byRef.get(ref);
      if (!s || !s.population.includes(g.population)) continue;
      if (!byPopulation.has(g.population)) byPopulation.set(g.population, new Set());
      byPopulation.get(g.population)!.add(s.versionId);
    }
  }
  const refineOptions = POPULATIONS.filter((p) => byPopulation.has(p)).map((p) => ({
    population: p,
    label: POPULATION_LABELS[p],
    versionIds: [...byPopulation.get(p)!],
  }));
  return { picked, refineOptions };
}

/** A ref from the tree, or a heading (with or without its "(pN-M)" pages) that exactly one section has. */
function resolveRef(tree: RenderedTree, ref: string): TreeSection | undefined {
  const exact = tree.byRef.get(ref);
  if (exact) return exact;
  const heading = ref.replace(/\s*\(p\d+-\d+\)\s*$/, "").trim();
  const matches = [...tree.byRef.values()].filter((s) => s.headingPath === heading);
  return matches.length === 1 ? matches[0] : undefined;
}

/** Last turn's sections as refs, for follow-ups; sections no longer in the tree are skipped. */
export function previousRefs(tree: RenderedTree, sectionIds: string[]): string[] {
  return sectionIds.flatMap((id) => {
    const s = tree.bySectionId.get(id);
    return s ? [s.ref] : [];
  });
}
