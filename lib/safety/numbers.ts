// Number + unit extraction for verification (spec §8.7). Unit synonyms are
// normalised (microgram = mcg = µg, IU = units), but mg and mcg never collapse.

export interface Quantity {
  value: string;
  unit: string;
}

// Longest alternatives first so "mcg" wins over "m…", "mmol" over "mm…".
const BASE_UNITS: [RegExp, string][] = [
  [/^(?:micrograms?|microg|mcg|µg|μg)$/i, "mcg"],
  [/^(?:milligrams?|mg)$/i, "mg"],
  [/^(?:grams?|g)$/i, "g"],
  [/^(?:kilograms?|kg)$/i, "kg"],
  [/^(?:millilit(?:re|er)s?|ml)$/i, "mL"],
  [/^(?:lit(?:re|er)s?|l)$/i, "L"],
  [/^(?:international units?|units?|iu)$/i, "units"],
  [/^mmol$/i, "mmol"],
  [/^meq$/i, "mEq"],
  [/^mmhg$/i, "mmHg"],
  [/^(?:joules?|j)$/i, "J"],
  [/^%$/, "%"],
  [/^(?:minutes?|mins?)$/i, "min"],
  [/^(?:hours?|hrs?|h)$/i, "hour"],
  [/^days?$/i, "day"],
  [/^weeks?$/i, "week"],
  [/^(?:years?|yrs?)$/i, "year"],
  [/^breaths?$/i, "breaths"],
  [/^(?:bpm|beats)$/i, "bpm"],
  [/^doses?$/i, "dose"],
];

const UNIT_WORD =
  "international units?|micrograms?|microg|milligrams?|kilograms?|millilit(?:re|er)s?|lit(?:re|er)s?|grams?|" +
  "mcg|µg|μg|mg|kg|ml|mmol|meq|mmhg|joules?|units?|iu|minutes?|mins?|hours?|hrs?|days?|weeks?|" +
  "years?|yrs?|breaths?|bpm|beats|doses?|g|l|j|h|%";

const NUM = String.raw`(?:\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?|\.\d+)`;
const RANGE_SEP = String.raw`\s*(?:-|–|—|‒|−|to)\s*`;

const QTY_RE = new RegExp(
  String.raw`(?<![\w.])(${NUM})(?:${RANGE_SEP}(${NUM}))?\s*` +
    String.raw`((?:${UNIT_WORD})(?:\s*/\s*(?:${UNIT_WORD}))*)(?![A-Za-z])`,
  "gi",
);
const NUM_RE = new RegExp(String.raw`(?<![\w.])${NUM}(?![\d])`, "g");

function canonicalValue(raw: string): string {
  return String(Number(raw.replace(/,/g, "")));
}

function canonicalUnitPart(part: string): string {
  const p = part.trim();
  for (const [re, canon] of BASE_UNITS) if (re.test(p)) return canon;
  return p.toLowerCase();
}

function canonicalUnit(raw: string): string {
  return raw.split("/").map(canonicalUnitPart).join("/");
}

/** Every number that carries a unit, with ranges split into both endpoints. */
export function extractQuantities(text: string): Quantity[] {
  const out: Quantity[] = [];
  for (const m of text.matchAll(QTY_RE)) {
    const unit = canonicalUnit(m[3]);
    out.push({ value: canonicalValue(m[1]), unit });
    if (m[2]) out.push({ value: canonicalValue(m[2]), unit });
  }
  return out;
}

/** Numbers that are not part of a quantity (counts, ratios, list positions). */
export function extractNumbers(text: string): string[] {
  const withoutQuantities = text.replace(QTY_RE, " ");
  return [...withoutQuantities.matchAll(NUM_RE)].map((m) => canonicalValue(m[0]));
}

export function sameQuantity(a: Quantity, b: Quantity): boolean {
  return a.value === b.value && a.unit === b.unit;
}
