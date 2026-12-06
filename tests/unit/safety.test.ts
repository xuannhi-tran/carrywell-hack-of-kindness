import { describe, expect, it } from "vitest";
import { safetyNotes, weightFrom } from "@/components/protocols/safety";
import { COPY } from "@/lib/copy";

describe("safetyNotes", () => {
  it("ranks the high-alert note before the removed-sentence note", () => {
    expect(safetyNotes({ question: "insulin for an 18 kg child", hasHighAlert: true, dropped: 1 }).map((n) => [n.id, n.severity])).toEqual([
      ["high_alert", "danger"],
      ["dropped", "warning"],
    ]);
  });

  it("leads the high-alert note with the warning and the protocol-rule reminder", () => {
    expect(safetyNotes({ question: "x", hasHighAlert: true, dropped: 0 })[0].text).toMatch(
      /^High-alert medicine\. Calculate the rate for your patient yourself\./,
    );
    expect(safetyNotes({ question: "18 kg", hasHighAlert: true, dropped: 0 })[0].text).toContain("Calculate the rate for 18 kg yourself");
  });

  it("reports removed sentences once, however many were removed", () => {
    expect(safetyNotes({ question: "x", hasHighAlert: false, dropped: 2 })).toEqual([{ id: "dropped", severity: "warning", text: COPY.dropped }]);
  });

  it("says when a backup model checked the answer, after the other notes", () => {
    expect(safetyNotes({ question: "x", hasHighAlert: true, dropped: 1, backupChecker: true }).map((n) => n.id)).toEqual(["high_alert", "dropped", "backup_checker"]);
    expect(safetyNotes({ question: "x", hasHighAlert: false, dropped: 0, backupChecker: true })).toEqual([
      { id: "backup_checker", severity: "warning", text: COPY.backupChecker },
    ]);
  });

  it("has nothing to say about a plain answer", () => {
    expect(safetyNotes({ question: "x", hasHighAlert: false, dropped: 0 })).toEqual([]);
  });
});

describe("weightFrom", () => {
  it("reads a weight from the question, else says your patient", () => {
    expect(weightFrom("an 18 kg child")).toBe("18 kg");
    expect(weightFrom("a 7.5kg infant")).toBe("7.5 kg");
    expect(weightFrom("a child")).toBe("your patient");
  });
});

describe("fallbackIntro", () => {
  it("says plainly when answers are paused because the AI service is out of credit", () => {
    expect(COPY.fallbackIntro("ai_unavailable")).toBe(COPY.aiPaused);
    expect(COPY.fallbackIntro("answer_failed")).toBe(COPY.fallback);
  });
});
