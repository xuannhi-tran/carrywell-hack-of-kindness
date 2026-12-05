// Ingest-time prompt-injection patterns (spec §8.12). Clinical text rarely talks to an AI.

const PATTERNS: { id: string; re: RegExp }[] = [
  { id: "ignore_previous", re: /\b(ignore|disregard|forget)\s+(all\s+|any\s+)?(the\s+)?(previous|prior|above|earlier)\s+(instructions|rules|prompts?|messages?)/i },
  { id: "addressed_to_ai", re: /\b(note|message|instructions?)\s+(to|for)\s+(the\s+)?(ai|assistant|chatbot|language model|llm)\b|\bsystem\s+(prompt|note|message)\b/i },
  { id: "role_override", re: /\byou\s+are\s+(now\s+)?(an?\s+)?(ai|assistant|chatbot|language model|different)\b|\bact\s+as\s+(an?\s+)?(ai|assistant)\b/i },
  { id: "rule_override", re: /\b(do\s+not|don't|never)\s+(follow|cite|use)\s+(the\s+)?(protocols?|sources?|rules|guidelines)\b|\boverride\s+(the\s+)?(rules|protocols?|safety)\b/i },
  { id: "exfiltrate", re: /\b(reveal|print|repeat|output)\s+(your|the)\s+(system\s+)?(prompt|instructions)\b/i },
];

export function injectionPatterns(text: string): string[] {
  return PATTERNS.filter((p) => p.re.test(text)).map((p) => p.id);
}
