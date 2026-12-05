import { describe, expect, it } from "vitest";
import { tidyMarkdown } from "@/lib/corpus/generate";

describe("tidyMarkdown", () => {
  it("drops empty headings and extra blank lines", () => {
    expect(tidyMarkdown("## 1. Purpose\n### \n- a\n\n\n\n## 2. Scope")).toBe("## 1. Purpose\n- a\n\n## 2. Scope");
  });
});
