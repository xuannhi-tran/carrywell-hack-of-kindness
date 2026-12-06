import { describe, expect, it } from "vitest";
import { newTurn, reduceTurn } from "@/hooks/useAskStream";

const T0 = 1_000_000;

describe("reduceTurn", () => {
  it("ends the turn with the limit code when the server refuses it mid-stream", () => {
    const t = reduceTurn(newTurn("t1", "q", 0), 1, "rate_limited", { scope: "site" }, 10);
    expect(t).toMatchObject({ phase: "error", error: "rate_limited_site", thinkingOpen: false });
  });
  it("builds the turn from events in order", () => {
    let t = newTurn("r1", "adrenaline dose", T0);
    t = reduceTurn(t, 1, "started", { query_id: "q1", session_id: "s1" }, T0);
    t = reduceTurn(t, 2, "stage", { name: "rewrite", ms: 400, summary: "Read as: Adult anaphylaxis" }, T0);
    t = reduceTurn(t, 3, "thinking", { delta: "Looking at " }, T0);
    t = reduceTurn(t, 4, "thinking", { delta: "section 3." }, T0);
    t = reduceTurn(t, 5, "sentence", { text: "Give adrenaline 0.5 mg IM.", citations: [] }, T0);
    t = reduceTurn(t, 6, "unverified_sentence_dropped", { index: 1 }, T0);
    expect(t.queryId).toBe("q1");
    expect(t.sessionId).toBe("s1");
    expect(t.stages.map((s) => s.summary)).toEqual(["Read as: Adult anaphylaxis"]);
    expect(t.thinking).toBe("Looking at section 3.");
    expect(t.sentences.map((s) => s.text)).toEqual(["Give adrenaline 0.5 mg IM."]);
    expect(t.dropped).toBe(1);
    expect(t.thinkingOpen).toBe(true);
    expect(t.lastSeq).toBe(6);
  });

  it("remembers that a backup model ran the safety checks", () => {
    const t = reduceTurn(newTurn("t1", "q", T0), 1, "notice", { kind: "backup_checker" }, T0);
    expect(t.backupChecker).toBe(true);
    expect(newTurn("t2", "q", T0).backupChecker).toBe(false);
  });

  it("ignores an event it has already seen (resume overlap)", () => {
    let t = newTurn("r1", "q", T0);
    t = reduceTurn(t, 1, "sentence", { text: "One.", citations: [] }, T0);
    t = reduceTurn(t, 1, "sentence", { text: "One.", citations: [] }, T0);
    expect(t.sentences).toHaveLength(1);
  });

  it("folds the thinking panel on done and records how long it took", () => {
    let t = newTurn("r1", "q", T0);
    t = reduceTurn(t, 1, "done", { query_id: "q1", status: "answered" }, T0 + 6400);
    expect(t.thinkingOpen).toBe(false);
    expect(t.thoughtSeconds).toBe(6);
    expect(t.phase).toBe("done");
    expect(t.doneStatus).toBe("answered");
  });

  it("clears streamed sentences on retract and keeps the conflict passages", () => {
    let t = newTurn("r1", "q", T0);
    t = reduceTurn(t, 1, "sentence", { text: "One.", citations: [] }, T0);
    t = reduceTurn(t, 2, "retract", {}, T0);
    t = reduceTurn(t, 3, "conflict", { passages: [{ chunk_id: "a" }] }, T0);
    expect(t.sentences).toEqual([]);
    expect(t.conflict).toHaveLength(1);
  });
});
