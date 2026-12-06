import { describe, expect, it } from "vitest";
import { getConfig } from "@/lib/config/config";
import { isPaused, noteFailure, noteSuccess, pauseProvider } from "@/lib/ai/breaker";

const { pause_ms, failures_to_pause } = getConfig().outage;
const T = 1_000_000;

describe("provider pause", () => {
  it("pauses a provider for the configured time, then lets calls through again", () => {
    pauseProvider("openai", "credit_balance_exhausted", T);
    expect(isPaused("openai", T + 1)).toBe(true);
    expect(isPaused("openai", T + pause_ms + 1)).toBe(false);
  });

  it("pauses one provider without pausing the other", () => {
    pauseProvider("jev", "HTTP 402", T);
    expect(isPaused("jev", T + 1)).toBe(true);
    expect(isPaused("openai", T + 1)).toBe(false);
  });

  it("pauses after the configured number of failures in a row", () => {
    for (let i = 0; i < failures_to_pause - 1; i++) noteFailure("jev", T);
    expect(isPaused("jev", T)).toBe(false);
    noteFailure("jev", T);
    expect(isPaused("jev", T)).toBe(true);
  });

  it("starts the failure count again after a success", () => {
    for (let i = 0; i < failures_to_pause - 1; i++) noteFailure("jev", T);
    noteSuccess("jev");
    noteFailure("jev", T);
    expect(isPaused("jev", T)).toBe(false);
  });
});
