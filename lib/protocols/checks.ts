import "server-only";
import { z } from "zod";
import { JevUnavailableError, jevNoul } from "@/lib/ai/jev";
import { asRetryable, openai, responseText } from "@/lib/ai/openai";
import { TimeoutError, withTimeout } from "@/lib/ai/timeout";
import { loadPrompt } from "@/lib/config/config";
import { log } from "@/lib/log";
import type { Ctx } from "./types";

// The three safety checks (manipulation, answerable, sentence support) run on Jev. When Jev is
// unavailable, out of credit or failing, gpt-5-mini answers the same yes/no question instead, and
// the doctor is told once per question, rather than the check being skipped.

export interface CheckResult {
  /** Probability the answer is yes: Jev's own, or 1 / 0 for the backup's yes / no. */
  p: number;
  by: "jev" | "backup";
}

const Verdict = z.object({ verdict: z.enum(["yes", "no"]) });
const JSON_SCHEMA = {
  type: "object",
  properties: { verdict: { type: "string", enum: ["yes", "no"] } },
  required: ["verdict"],
  additionalProperties: false,
};

const noticed = new WeakSet<Ctx>();

async function backupVerdict(text: string, question: string, ctx: Ctx): Promise<number> {
  const ms = ctx.cfg.timeouts_ms.backup_check;
  const res = await withTimeout(
    asRetryable(() =>
      openai().responses.create(
        {
          model: ctx.cfg.models.small,
          reasoning: { effort: ctx.cfg.models.small_effort },
          instructions: loadPrompt("check-backup"),
          input: JSON.stringify({ question, text }),
          text: { format: { type: "json_schema", name: "check", schema: JSON_SCHEMA, strict: true } },
        },
        { signal: AbortSignal.timeout(ms) },
      ),
    ),
    ms,
    "backup_check",
  );
  return Verdict.parse(JSON.parse(responseText(res))).verdict === "yes" ? 1 : 0;
}

/**
 * Asks Jev the probability that `question` holds for `text`; if Jev is unavailable, asks the backup
 * model. Throws the original JevUnavailableError or TimeoutError when both fail, so callers keep
 * their existing handling for that case.
 */
export async function jevOrBackup(text: string, question: string, opts: { timeoutMs: number }, ctx: Ctx): Promise<CheckResult> {
  try {
    return { p: await jevNoul(text, question, opts), by: "jev" };
  } catch (jevErr) {
    if (!(jevErr instanceof JevUnavailableError || jevErr instanceof TimeoutError)) throw jevErr;
    let p: number;
    try {
      p = await backupVerdict(text, question, ctx);
    } catch (err) {
      log.warn("backup_check_failed", { reason: err instanceof Error ? err.name : "unknown" });
      throw jevErr;
    }
    if (!noticed.has(ctx)) {
      noticed.add(ctx);
      await ctx.emit({ type: "notice", data: { kind: "backup_checker" } });
    }
    return { p, by: "backup" };
  }
}
