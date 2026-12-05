import { describe, expect, it } from "vitest";
import { extractNumbers, extractQuantities } from "@/lib/safety/numbers";

describe("extractQuantities", () => {
  it("extracts a dose with its unit", () => {
    expect(extractQuantities("0.5 mg IM")).toEqual([{ value: "0.5", unit: "mg" }]);
  });

  it("normalises microgram to mcg", () => {
    expect(extractQuantities("500 microgram")[0].unit).toBe("mcg");
    expect(extractQuantities("500 µg")[0].unit).toBe("mcg");
  });

  it("reads microg (RCH style) as mcg, alone and in compound units", () => {
    expect(extractQuantities("150 microg")).toEqual([{ value: "150", unit: "mcg" }]);
    expect(extractQuantities("0.1 microg/kg/min")).toEqual([{ value: "0.1", unit: "mcg/kg/min" }]);
  });

  it("never collapses mg and mcg", () => {
    expect(extractQuantities("0.5 mg")[0].unit).not.toBe(extractQuantities("0.5 mcg")[0].unit);
  });

  it("splits a range into both endpoints with the unit", () => {
    expect(extractQuantities("Commence at 0.5–1 mL/kg/hour")).toEqual([
      { value: "0.5", unit: "mL/kg/hour" },
      { value: "1", unit: "mL/kg/hour" },
    ]);
  });

  it("normalises unit synonyms in compound units", () => {
    expect(extractQuantities("0.1 IU/kg/hr")).toEqual([{ value: "0.1", unit: "units/kg/hour" }]);
    expect(extractQuantities("20 ml/kg")).toEqual([{ value: "20", unit: "mL/kg" }]);
  });

  it("handles thousands separators and percentages", () => {
    expect(extractQuantities("1,000 units and 5% dextrose")).toEqual([
      { value: "1000", unit: "units" },
      { value: "5", unit: "%" },
    ]);
  });
});

describe("extractNumbers", () => {
  it("returns numbers that have no unit", () => {
    expect(extractNumbers("repeat 3 times, 0.5 mg each")).toEqual(["3"]);
  });
});
