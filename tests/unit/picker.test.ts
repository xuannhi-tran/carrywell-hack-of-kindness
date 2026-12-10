import { describe, expect, it } from "vitest";
import { pickSections, previousRefs } from "@/lib/protocols/picker";
import { fallbackRewrite, type Rewrite } from "@/lib/protocols/rewrite";
import { renderTree, type TreeSection } from "@/lib/protocols/tree";
import type { Population } from "@/lib/protocols/types";

const section = (ref: string, population: Population[], versionId = `ver-${ref}`): TreeSection => ({
  ref,
  sectionId: `sec-${ref}`,
  versionId,
  title: `Protocol ${ref}`,
  version: "1.0",
  population,
  headingPath: `Heading ${ref}`,
  pageStart: 1,
  pageEnd: 1,
  summary: "",
  table: false,
  highAlert: false,
  flowchart: false,
});

const tree = renderTree(
  [
    section("S1", ["adult"]),
    section("S2", ["adult"]),
    section("S3", ["paediatric"]),
    section("S4", ["paediatric"]),
    section("S5", ["obstetric"]),
    section("S6", []),
  ],
  {},
);

const rw = (o: Partial<Rewrite>): Rewrite => ({ ...fallbackRewrite("q"), fallback: false, ...o });

describe("pickSections", () => {
  it("keeps the model's order and drops unknown and repeated refs", () => {
    const { picked } = pickSections(
      rw({ sections: [{ ref: "S2", reason: "b" }, { ref: "S99", reason: "x" }, { ref: "S1", reason: "a" }, { ref: "S2", reason: "again" }] }),
      tree,
      6,
      "adult",
    );
    expect(picked.map((p) => [p.section.ref, p.reason])).toEqual([
      ["S2", "b"],
      ["S1", "a"],
    ]);
  });

  // Seen in the bench: gpt-5-mini sometimes writes the heading, as shown in the contents, instead of the ref.
  it("accepts a heading in place of its ref when exactly one section has it", () => {
    const shared = renderTree(
      [section("S1", ["adult"]), { ...section("S2", ["adult"]), headingPath: "6. Special considerations" }, { ...section("S3", []), headingPath: "6. Special considerations" }],
      {},
    );
    const { picked } = pickSections(
      rw({
        sections: [
          { ref: "Heading S1 (p1-1)", reason: "with pages" },
          { ref: "Heading S1", reason: "repeat" },
          { ref: "6. Special considerations", reason: "two sections have this heading" },
        ],
      }),
      shared,
      6,
      "adult",
    );
    expect(picked.map((p) => [p.section.ref, p.reason])).toEqual([["S1", "with pages"]]);
  });

  it("stops at the section limit", () => {
    const refs = ["S1", "S2", "S3", "S4", "S5", "S6"].map((ref) => ({ ref, reason: "r" }));
    expect(pickSections(rw({ sections: refs }), tree, 3, "adult").picked.map((p) => p.section.ref)).toEqual(["S1", "S2", "S3"]);
  });

  it("turns other-group sections into refine options, in population order", () => {
    const { refineOptions } = pickSections(
      rw({
        other_groups: [
          { population: "obstetric", refs: ["S5"] },
          { population: "paediatric", refs: ["S3", "S4"] },
        ],
      }),
      tree,
      6,
      "adult",
    );
    expect(refineOptions).toEqual([
      { population: "paediatric", label: "Child", versionIds: ["ver-S3", "ver-S4"] },
      { population: "obstetric", label: "Pregnancy", versionIds: ["ver-S5"] },
    ]);
  });

  it("ignores other-group refs that are unknown, for the answered group, or not that group's protocol", () => {
    const { refineOptions } = pickSections(
      rw({
        other_groups: [
          { population: "adult", refs: ["S1"] }, // the group already answered
          { population: "paediatric", refs: ["S1", "S99"] }, // S1 is adult-only; S99 doesn't exist
          { population: "obstetric", refs: ["S6"] }, // all-groups protocol: not specific to pregnancy
        ],
      }),
      tree,
      6,
      "adult",
    );
    expect(refineOptions).toEqual([]);
  });

  it("lists a version once even when several of its sections are named", () => {
    const shared = renderTree([section("S1", ["paediatric"], "v-p"), section("S2", ["paediatric"], "v-p")], {});
    const { refineOptions } = pickSections(rw({ other_groups: [{ population: "paediatric", refs: ["S1", "S2"] }] }), shared, 6, "adult");
    expect(refineOptions[0].versionIds).toEqual(["v-p"]);
  });
});

describe("previousRefs", () => {
  it("maps last turn's section ids to refs and skips sections no longer in the tree", () => {
    expect(previousRefs(tree, ["sec-S3", "sec-superseded", "sec-S1"])).toEqual(["S3", "S1"]);
  });
});
