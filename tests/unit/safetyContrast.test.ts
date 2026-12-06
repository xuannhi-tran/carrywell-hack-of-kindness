import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The safety strip's only colour is its left rule and icons, so those must stay visible
// (WCAG 1.4.11: 3:1 for meaningful graphics) on the surface in both themes.
const css = readFileSync("app/globals.css", "utf8");
const block = (sel: string) => css.slice(css.indexOf(sel), css.indexOf("}", css.indexOf(sel)));
const vars = (b: string) => Object.fromEntries([...b.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));
const light = vars(block("@theme {"));
const dark = { ...light, ...vars(block('[data-theme="dark"] {')) };

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

describe("safety strip colours", () => {
  it.each([["light", light], ["dark", dark]] as const)("rule and icon colours reach 3:1 on the surface in %s", (_, t) => {
    for (const token of ["color-danger", "color-warning-icon"]) expect(contrast(t[token], t["color-bg-surface"]), token).toBeGreaterThanOrEqual(3);
  });

  it("draws the warning rule in the icon colour, not the faint border tint", () => {
    expect(readFileSync("components/protocols/SafetyStrip.tsx", "utf8")).toContain('warning: "border-l-warning-icon"');
  });
});
