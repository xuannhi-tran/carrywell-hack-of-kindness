import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Spacing sits on one 4px grid (spec: 2026-12-06-answer-layout-polish-design.md, "Spacing"):
// no half steps (gap-2.5) and no arbitrary pixel spacing (p-[3px]) on gap, padding, margin or space-*.
const ROOTS = ["components", "app"];
const SKIP = [path.join("components", "ui")]; // generated shadcn/ui primitives
const OFF_GRID = /(?<![\w-])-?(?:gap|gap-x|gap-y|p|px|py|pt|pb|pl|pr|ps|pe|m|mx|my|mt|mb|ml|mr|ms|me|space-x|space-y)-(?:\d+\.5|\[[^\]]+\])(?![\w.])/g;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    if (SKIP.includes(p)) return [];
    return statSync(p).isDirectory() ? files(p) : p.endsWith(".tsx") ? [p] : [];
  });
}

describe("spacing", () => {
  it("uses only 4px-grid spacing utilities", () => {
    const offenders = ROOTS.flatMap(files).flatMap((f) => [...readFileSync(f, "utf8").matchAll(OFF_GRID)].map((m) => `${f}: ${m[0]}`));
    expect(offenders).toEqual([]);
  });
});
