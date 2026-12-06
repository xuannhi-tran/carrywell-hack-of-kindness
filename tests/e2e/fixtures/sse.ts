// Recorded-style SSE bodies for UI tests (shapes per spec §9).
type Ev = [string, unknown];

export function sse(events: Ev[]): string {
  return events.map(([type, data], i) => `id: ${i + 1}\nevent: ${type}\ndata: ${JSON.stringify(data)}\n\n`).join("");
}

const Q = "11111111-1111-4111-8111-111111111111";
const S = "22222222-2222-4222-8222-222222222222";
const V = "33333333-3333-4333-8333-333333333333";
const started: Ev = ["started", { query_id: Q, session_id: S }];
const done = (status: string): Ev => ["done", { query_id: Q, status }];
const cite = (quote: string, page = 2) => ({ chunk_id: "c1", version_id: V, title: "Anaphylaxis Management (Adult)", version: "3.2", page_no: page, quote });

export const answered = sse([
  started,
  ["stage", { name: "rewrite", ms: 420, summary: "Read as: Adult anaphylaxis: adrenaline dose" }],
  ["interpretation", { expansions: [], population: "adult", population_was_stated: false }],
  ["stage", { name: "retrieve", ms: 180, summary: "Searched the protocols: 30 passages from 6 protocols" }],
  ["refine_options", { options: [{ population: "paediatric", label: "Child", version_ids: [V] }] }],
  ["stage", { name: "rerank", ms: 900, summary: "6 of 30 passages kept as relevant" }],
  ["thinking", { delta: "Section 3 gives the IM dose." }],
  ["sentence", { text: "Give adrenaline 0.5 mg IM into the anterolateral thigh.", citations: [cite("adrenaline 0.5 mg IM")] }],
  ["sentence", { text: "Repeat every 5 minutes if there is no improvement.", citations: [cite("every 5 minutes")] }],
  done("answered"),
]);

export const clarify = sse([started, ["clarification_needed", { term: "MS", options: ["magnesium sulfate", "morphine sulfate"] }], done("clarification_needed")]);

export const noMatch = sse([
  started,
  ["no_match", { closest: [
    { version_id: V, title: "Oxygen Therapy (Adult)", version: "2.0" },
    { version_id: V, title: "Diving Injuries", version: "1.1" },
    { version_id: V, title: "Retrieval and Transfer", version: "4.0" },
  ] }],
  done("no_match"),
]);

/** A conflict passage: its markdown carries a dose table under the opening sentence. */
const passage = (title: string, text: string) => ({
  chunk_id: title, version_id: V, title, version: "1.0", page_start: 3, page_end: 3, source_text: text,
  display_md: `${text}

| Intervention | Dose | Route |
|---|---|---|
| Fluid bolus | ${text.match(/\d+ mL\/kg/)?.[0] ?? ""} | IV |`,
  derived: false,
});
export const conflict = sse([
  started,
  ["conflict", { passages: [passage("Sepsis (Paediatric)", "Bolus 10 mL/kg sodium chloride 0.9%."), passage("IV Fluids (Paediatric)", "Bolus 20 mL/kg sodium chloride 0.9%.")] }],
  done("conflict"),
]);

export const highAlert = sse([
  started,
  ["sentence", { text: "Start insulin at 0.05 units/kg/hour.", citations: [cite("0.05 units/kg/hour", 4)] }],
  ["full_table", { chunk_id: "t1", version_id: V, page_no: 4, markdown: "| Weight | Rate |\n|---|---|\n| per kg | 0.05 units/kg/hour |" }],
  done("answered"),
]);

export const dropped = sse([
  started,
  ["sentence", { text: "Give adrenaline 0.5 mg IM.", citations: [cite("adrenaline 0.5 mg IM")] }],
  ["unverified_sentence_dropped", { index: 1 }],
  ["unverified_sentence_dropped", { index: 2 }],
  done("answered"),
]);

export const xss = sse([
  started,
  ["sentence", { text: "Give adrenaline <img src=x onerror=alert(1)> now.", citations: [cite("adrenaline 0.5 mg IM")] }],
  done("answered"),
]);

/** A high-alert answer that also lost a sentence: exercises the answer → safety → table → sources order. */
export const highAlertDropped = sse([
  started,
  ["sentence", { text: "Start insulin at 0.05 units/kg/hour.", citations: [cite("0.05 units/kg/hour", 4)] }],
  ["unverified_sentence_dropped", { index: 1 }],
  ["full_table", { chunk_id: "t1", version_id: V, page_no: 4, markdown: "| Weight | Rate |\n|---|---|\n| per kg | 0.05 units/kg/hour |" }],
  done("answered"),
]);

/** An answer whose reading expanded an abbreviation, so "Change" offers an alternative. */
export const expanded = sse([
  started,
  ["interpretation", { expansions: [{ term: "IM", read_as: "intramuscular", alternatives: ["intramuscular injection"] }], population: "adult", population_was_stated: false }],
  ["sentence", { text: "Give adrenaline 0.5 mg IM into the anterolateral thigh.", citations: [cite("adrenaline 0.5 mg IM")] }],
  done("answered"),
]);

/** A cited protocol with a very long title: the source pill and table caption must wrap. */
const LONG_TITLE = "Management of Severe Acute Hyperkalaemia With Cardiac Changes in Children and Adolescents Presenting to Rural Emergency Departments Without Onsite Paediatrics";
export const longTitle = sse([
  started,
  ["sentence", { text: "Give calcium gluconate 10% as per the table.", citations: [{ ...cite("calcium gluconate", 3), title: LONG_TITLE }] }],
  ["full_table", { chunk_id: "t2", version_id: V, page_no: 3, markdown: "| Medicine | Dose |\n|---|---|\n| Calcium gluconate 10% | per table |" }],
  done("answered"),
]);

// A dosing table whose version no sentence cites (its citing sentence was dropped).
export const uncitedTable = sse([
  started,
  ["sentence", { text: "Start insulin at 0.05 units/kg/hour.", citations: [cite("0.05 units/kg/hour", 4)] }],
  ["full_table", { chunk_id: "t3", version_id: "44444444-4444-4444-8444-444444444444", page_no: 2, markdown: "| Weight | Rate |\n|---|---|\n| per kg | 0.05 units/kg/hour |" }],
  done("answered"),
]);
