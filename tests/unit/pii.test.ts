import { describe, expect, it } from "vitest";
import { scrub } from "@/lib/safety/pii";
import { log } from "@/lib/log";

describe("scrub", () => {
  it("replaces a titled name and counts it", () => {
    const r = scrub("Mrs Smith, 72, chest pain");
    expect(r.text).toBe("[NAME], 72, chest pain");
    expect(r.removed.name).toBe(1);
  });

  it("replaces a date of birth", () => {
    const r = scrub("DOB 03/04/1951 anaphylaxis");
    expect(r.text).toContain("[DOB]");
    expect(r.text).not.toContain("1951");
    expect(r.removed.dob).toBe(1);
  });

  it("replaces a Medicare number", () => {
    expect(scrub("Medicare 2123 45670 1").text).toContain("[MEDICARE]");
    expect(scrub("Medicare 2123 45670 1").text).not.toMatch(/\d/);
  });

  it("replaces an MRN", () => {
    expect(scrub("MRN 00123456").text).toBe("[MRN]");
  });

  it("replaces a mobile number", () => {
    expect(scrub("call 0412 345 678").text).toBe("call [PHONE]");
  });

  it("replaces an email and a street address", () => {
    const r = scrub("lives at 12 Wattle Street, email jo.bloggs@example.com");
    expect(r.text).toBe("lives at [ADDRESS], email [EMAIL]");
  });

  it("keeps ages and weights", () => {
    expect(scrub("18 kg child, 4 years").text).toBe("18 kg child, 4 years");
  });

  it("replaces a Dr title name", () => {
    expect(scrub("Dr Demo asks about DKA").text).toBe("[NAME] asks about DKA");
  });

  it("does not treat the abbreviation MS as a title", () => {
    expect(scrub("MS for pre-eclampsia").text).toBe("MS for pre-eclampsia");
  });

  it("keeps doses, rates and ratios", () => {
    const q = "adrenaline 1:1000 0.5 mg IM, insulin 0.05-0.1 units/kg/hour";
    expect(scrub(q).text).toBe(q);
  });
});

describe("log", () => {
  it("throws in test when given a raw question field", () => {
    expect(() => log.info("x", { question: "a" })).toThrow();
  });

  it("accepts a query id", () => {
    expect(() => log.info("x", { query_id: "q1" })).not.toThrow();
  });
});
