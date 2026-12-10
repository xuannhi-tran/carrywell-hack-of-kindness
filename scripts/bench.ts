// pnpm bench [baseUrl] [rounds=3] [outFile] — asks real questions over HTTP, the way a browser does, and times
// each one: first pipeline step on screen, first reasoning text, first verified sentence (TTFT), and
// the whole answer. Real models and the configured database: each question costs real API money and
// counts toward the demo's question cap. Results go to outFile (default bench-results.json); a summary and a comparison block (covered/designed) are printed.
import { writeFileSync } from "node:fs";

const BASE = process.argv[2] ?? "http://localhost:3200";
const ROUNDS = Number(process.argv[3] ?? 3);
const OUT = process.argv[4] ?? "bench-results.json";

type Expect = "answered" | "no_match" | "conflict" | "clarification_needed";

const QUESTIONS: { q: string; expect: Expect }[] = [
  { q: "adult anaphylaxis adrenaline dose?", expect: "answered" },
  { q: "insulin infusion for an 18 kg child in DKA", expect: "answered" },
  { q: "naloxone dose for an adult opioid overdose", expect: "answered" },
  { q: "magnesium sulfate loading dose for eclampsia", expect: "answered" },
  { q: "maintenance fluids for a 20 kg child", expect: "answered" },
  { q: "treatment of hyperkalaemia in a child with ECG changes", expect: "answered" },
  { q: "when should antivenom be given for snakebite in a child", expect: "answered" },
  { q: "contraindications to thrombolysis in STEMI", expect: "answered" },
  { q: "what information to give when calling for retrieval", expect: "answered" },
  { q: "fluid bolus for a child in septic shock", expect: "conflict" },
  { q: "hyperbaric oxygen referral criteria", expect: "no_match" },
  { q: "MS dose for pre-eclampsia", expect: "clarification_needed" },
];

interface Result {
  round: number;
  question: string;
  expect: Expect;
  status: string;
  ok: boolean;
  retrieveSummary?: string;
  firstStageMs?: number;
  firstThinkingMs?: number;
  firstSentenceMs?: number;
  totalMs: number;
  sentences: number;
  dropped: number;
  stages: Record<string, number>;
}

async function guestCookie(): Promise<string> {
  const res = await fetch(`${BASE}/`, { redirect: "manual" });
  const cookie = res.headers.getSetCookie().find((c) => c.startsWith("cw_session="));
  if (!cookie) throw new Error("no guest cookie from the proxy");
  return cookie.split(";")[0];
}

async function ask(cookie: string, question: string, expect: Expect, round: number): Promise<Result> {
  const t0 = performance.now();
  const at = () => Math.round(performance.now() - t0);
  const res = await fetch(`${BASE}/api/protocols/ask`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ client_request_id: crypto.randomUUID(), question }),
  });
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  const r: Result = { round, question, expect, status: "unknown", ok: false, totalMs: 0, sentences: 0, dropped: 0, stages: {} };
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    let i: number;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const frame = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const type = /^event: (.*)$/m.exec(frame)?.[1];
      const data = /^data: (.*)$/m.exec(frame)?.[1];
      if (!type) continue;
      const d = data ? JSON.parse(data) : {};
      if (type === "stage") {
        r.firstStageMs ??= at();
        r.stages[d.name] = d.ms;
        if (d.name === "retrieve") r.retrieveSummary = d.summary;
      } else if (type === "thinking") r.firstThinkingMs ??= at();
      else if (type === "sentence") {
        r.firstSentenceMs ??= at();
        r.sentences += 1;
      } else if (type === "unverified_sentence_dropped") r.dropped += 1;
      else if (type === "done") r.status = d.status;
    }
  }
  r.totalMs = at();
  r.ok = r.status === expect;
  return r;
}

const pct = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};
const fmt = (ms?: number) => (ms === undefined ? "-" : `${(ms / 1000).toFixed(1)} s`);

async function main() {
  const results: Result[] = [];
  for (let round = 1; round <= ROUNDS; round++) {
    for (const { q, expect } of QUESTIONS) {
      // A fresh guest per question keeps the benchmark under the per-visitor caps (5 an hour, 20 a day).
      const r = await ask(await guestCookie(), q, expect, round);
      results.push(r);
      console.log(`[${round}] ${r.status.padEnd(14)} stage ${fmt(r.firstStageMs).padStart(6)}  first sentence ${fmt(r.firstSentenceMs).padStart(6)}  total ${fmt(r.totalMs).padStart(6)}  ${q}`);
    }
  }
  writeFileSync(OUT, JSON.stringify(results, null, 2));

  const answered = results.filter((r) => r.status === "answered" && r.firstSentenceMs !== undefined);
  const row = (label: string, xs: number[]) =>
    console.log(`${label.padEnd(30)} n=${String(xs.length).padStart(2)}  median ${fmt(pct(xs, 50)).padStart(6)}  p90 ${fmt(pct(xs, 90)).padStart(6)}  min ${fmt(Math.min(...xs)).padStart(6)}  max ${fmt(Math.max(...xs)).padStart(6)}`);
  console.log("\nAll questions");
  row("first step on screen", results.flatMap((r) => (r.firstStageMs === undefined ? [] : [r.firstStageMs])));
  row("whole query", results.map((r) => r.totalMs));
  console.log("\nAnswered questions");
  row("first reasoning text", answered.flatMap((r) => (r.firstThinkingMs === undefined ? [] : [r.firstThinkingMs])));
  row("first verified sentence (TTFT)", answered.map((r) => r.firstSentenceMs!));
  row("whole answer", answered.map((r) => r.totalMs));
  console.log("\nStage medians (answered)");
  const names = [...new Set(answered.flatMap((r) => Object.keys(r.stages)))];
  for (const n of names) row(`  ${n}`, answered.flatMap((r) => (n in r.stages ? [r.stages[n]] : [])));
  const statuses = results.reduce<Record<string, number>>((m, r) => ({ ...m, [r.status]: (m[r.status] ?? 0) + 1 }), {});
  console.log("\nOutcomes", statuses, "dropped sentences", results.reduce((s, r) => s + r.dropped, 0));
}

void main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
