// Pauses an AI provider that has run out of credit, or keeps failing, so each question stops
// paying a round-trip (and a retry) to learn the same thing. Per process: every server instance
// learns on its own, and tries the provider again once the pause ends.
import { getConfig } from "@/lib/config/config";
import { log } from "@/lib/log";

export type Provider = "openai" | "jev";

/** The provider refused for credit or a spend limit, or is paused after doing so. */
export class CreditExhaustedError extends Error {
  constructor(public readonly provider: Provider, public readonly reason: string) {
    super(`${provider} unavailable: ${reason}`);
    this.name = "CreditExhaustedError";
  }
}

const pausedUntil = new Map<Provider, number>();
const failures = new Map<Provider, number>();

export function isPaused(p: Provider, now = Date.now()): boolean {
  return (pausedUntil.get(p) ?? 0) > now;
}

export function pauseProvider(p: Provider, reason: string, now = Date.now()): void {
  const { pause_ms } = getConfig().outage;
  // Logged as an error so the operator sees it: answers stay degraded until credit is added.
  if (!isPaused(p, now)) log.error("ai_provider_paused", { provider: p, reason, pause_ms });
  pausedUntil.set(p, now + pause_ms);
  failures.set(p, 0);
}

/** Counts a failed call; enough in a row pauses the provider. */
export function noteFailure(p: Provider, now = Date.now()): void {
  const n = (failures.get(p) ?? 0) + 1;
  failures.set(p, n);
  if (n >= getConfig().outage.failures_to_pause) pauseProvider(p, `${n} failures in a row`, now);
}

export function noteSuccess(p: Provider): void {
  failures.set(p, 0);
}

/** Tests only. */
export function resetBreakers(): void {
  pausedUntil.clear();
  failures.clear();
}
