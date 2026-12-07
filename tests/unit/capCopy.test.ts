import { describe, expect, it } from "vitest";
import { getConfig } from "@/lib/config/config";
import { COPY } from "@/lib/copy";
import { capLimits } from "@/lib/protocols/capLimits";

describe("question limits", () => {
  it("allows each visitor 5 questions an hour and 20 a day", () => {
    expect(capLimits(getConfig().limits)).toEqual({ perVisitorHour: 5, perVisitorDay: 20, perSiteDay: 300 });
  });

  it("tells a visitor at the daily limit how long it lasts", () => {
    expect(COPY.rateLimitedVisitorDay(20)).toBe("You've asked 20 questions in the last 24 hours, the demo limit. Try again tomorrow.");
  });
});
