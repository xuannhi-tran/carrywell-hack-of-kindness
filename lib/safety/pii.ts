// Local, heuristic removal of patient details before any model call, storage or log
// (spec §8.1). Demo-grade: production would use a local NER model.
// Ages and weights are kept on purpose: clinically relevant, not identifying alone.

export type PiiKind = "name" | "dob" | "medicare" | "mrn" | "phone" | "email" | "address";

export interface ScrubResult {
  text: string;
  removed: Record<PiiKind, number>;
}

const STREET = "St|Street|Rd|Road|Ave|Avenue|Dr|Drive|Ct|Court|Pl|Place|Cres|Crescent|Hwy|Highway|Ln|Lane|Tce|Terrace";

// Order matters: specific number formats before the generic phone pattern, and
// addresses before names (an address can contain capitalised words).
const RULES: { kind: PiiKind; re: RegExp; placeholder: string }[] = [
  { kind: "email", re: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, placeholder: "[EMAIL]" },
  { kind: "medicare", re: /\b\d{4}\s?\d{5}\s?\d{1,2}\b/g, placeholder: "[MEDICARE]" },
  { kind: "mrn", re: /\b(?:MRN|URN|UR)\s*(?:no\.?|number)?\s*[:#]?\s*\d{4,}\b/gi, placeholder: "[MRN]" },
  {
    kind: "phone",
    re: /(?:\+61\s?|\b0)[2-478](?:[\s-]?\d){8}\b/g,
    placeholder: "[PHONE]",
  },
  { kind: "dob", re: /\b\d{1,2}[/.-]\d{1,2}[/.-](?:\d{4}|\d{2})\b/g, placeholder: "[DOB]" },
  {
    kind: "address",
    re: new RegExp(`\\b\\d+[A-Za-z]?\\s+(?:[A-Z][a-z]+\\s+){1,3}(?:${STREET})\\b\\.?`, "g"),
    placeholder: "[ADDRESS]",
  },
  // Case-sensitive titles, so the abbreviation "MS" (magnesium/morphine sulfate) is untouched.
  {
    kind: "name",
    re: /\b(?:Mr|Mrs|Ms|Miss|Mx|Dr|Prof)\.?\s+[A-Z][a-zA-Z'-]+(?:\s+[A-Z][a-zA-Z'-]+)?/g,
    placeholder: "[NAME]",
  },
];

export function scrub(input: string): ScrubResult {
  const removed: Record<PiiKind, number> = {
    name: 0,
    dob: 0,
    medicare: 0,
    mrn: 0,
    phone: 0,
    email: 0,
    address: 0,
  };
  let text = input;
  for (const { kind, re, placeholder } of RULES) {
    text = text.replace(re, () => {
      removed[kind] += 1;
      return placeholder;
    });
  }
  return { text, removed };
}
