import { describe, expect, it } from "vitest";
import { clarifiedQuestion } from "@/hooks/useAskStream";

describe("clarifiedQuestion", () => {
  it("puts the chosen meaning in place of the abbreviation", () => {
    expect(clarifiedQuestion("MS dose for pre-eclampsia", { term: "MS", choice: "magnesium sulfate" })).toBe("magnesium sulfate dose for pre-eclampsia");
  });
  it("matches the term as a whole word only, any case", () => {
    expect(clarifiedQuestion("what is the ms dose? MSK too", { term: "MS", choice: "magnesium sulfate" })).toBe("what is the magnesium sulfate dose? MSK too");
  });
  it("adds the choice when the term isn't in the question", () => {
    expect(clarifiedQuestion("dose for pre-eclampsia", { term: "MS", choice: "magnesium sulfate" })).toBe("dose for pre-eclampsia (MS: magnesium sulfate)");
  });
});
