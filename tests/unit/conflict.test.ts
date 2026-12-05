import { describe, expect, it } from "vitest";
import { detectPossibleConflict } from "@/lib/protocols/conflict";
import { makeChunk } from "../helpers/chunks";

const fluid = (id: string, versionId: string, text: string, population: ("adult" | "paediatric")[] = ["paediatric"]) =>
  makeChunk(id, { versionId, drugs: ["sodium chloride"], population, sourceText: text });

describe("detectPossibleConflict", () => {
  it("is true when two protocols give different amounts of the same drug", () => {
    expect(detectPossibleConflict([fluid("a", "sepsis", "10 mL/kg bolus"), fluid("b", "fluids", "20 mL/kg bolus")])).toBe(true);
  });

  it("is false within one protocol", () => {
    expect(detectPossibleConflict([fluid("a", "sepsis", "10 mL/kg bolus"), fluid("b", "sepsis", "20 mL/kg bolus")])).toBe(false);
  });

  it("is false when two protocols agree", () => {
    expect(detectPossibleConflict([fluid("a", "sepsis", "20 mL/kg bolus"), fluid("b", "fluids", "20 mL/kg bolus")])).toBe(false);
  });

  it("is false for different patient groups", () => {
    expect(detectPossibleConflict([fluid("a", "adult", "20 mL/kg", ["adult"]), fluid("b", "paeds", "10 mL/kg", ["paediatric"])])).toBe(false);
  });
});
