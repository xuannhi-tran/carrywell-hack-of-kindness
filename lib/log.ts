// Structured logger that never carries a doctor's question (SEC-1). Log the
// query_id instead; fields that could hold free text are refused.

const FORBIDDEN = new Set(["question", "text", "raw"]);

type Fields = { query_id?: string; [key: string]: unknown };
type Level = "info" | "warn" | "error";

function write(level: Level, event: string, fields: Fields = {}): void {
  const bad = Object.keys(fields).filter((k) => FORBIDDEN.has(k));
  if (bad.length > 0) {
    if (process.env.NODE_ENV !== "production") {
      throw new Error(`log: refused field(s) ${bad.join(", ")}; log query_id instead`);
    }
    for (const k of bad) delete fields[k];
  }
  const line = JSON.stringify({ level, event, at: new Date().toISOString(), ...fields });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const log = {
  info: (event: string, fields?: Fields) => write("info", event, fields),
  warn: (event: string, fields?: Fields) => write("warn", event, fields),
  error: (event: string, fields?: Fields) => write("error", event, fields),
};
