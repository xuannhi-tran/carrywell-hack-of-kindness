// Exact UI strings from .claude/docs/03-UX-UI-Design.md §7 (copy deck). Change them there first.
const FALLBACK = "Answers are unavailable right now. Here are the most relevant protocol passages.";
const AI_PAUSED =
  "Written answers are paused because the AI service this demo uses has run out of credit. Here are the protocol passages that best match your question.";

export const COPY = {
  emptyHeading: "Ask about this hospital's protocols",
  /** Suggested questions on an empty case: one per demo moment the corpus supports. */
  suggestedQuestions: [
    "Adult anaphylaxis: adrenaline dose?",
    "Insulin infusion for an 18 kg child in DKA?",
    "Fluid bolus for a child in septic shock?",
    "MS dose for pre-eclampsia?",
  ],
  suggestedLabel: "Suggested questions",
  quickOpenHint: "Open a protocol by name:",
  emptyBody: (n: number) =>
    n === 0
      ? "No protocols are loaded yet. Once they are, answers come only from Wattle Creek's current protocols, with the exact source page beside each one."
      : `Answers come only from Wattle Creek's ${n} current ${n === 1 ? "protocol" : "protocols"}, with the exact source page beside each one. If no protocol covers your question, you'll be told so.`,
  placeholderFirst: "Ask a clinical question…",
  placeholderFollow: "Ask a follow-up…",
  placeholderBusy: "Wait for the answer to finish…",
  thinkingLive: "How this answer is being found",
  thinkingDone: "How this answer was found",
  thinkingChip: (s: number) => `Thought for ${s} s`,
  thinkingDivider: "Model's working: not checked against protocols",
  readAsPrefix: "Read as:",
  refinePrefix: "Also covered by the protocols:",
  dropped:
    "One sentence was removed because a number in it didn't match the protocol. Read the highlighted page for the full detail.",
  unverified: "This answer couldn't be checked against the protocols, so it isn't shown. Here are the most relevant passages.",
  noMatchHeading: "No Wattle Creek protocol covers this.",
  /** n is null where the count isn't known (a past case). */
  noMatchBody: (n: number | null) =>
    n === null
      ? "None of the hospital's current protocols answer this question, so no answer is given. This tool doesn't fill gaps with general medical knowledge."
      : n === 0
      ? "No protocols are loaded yet, so no answer is given. This tool doesn't fill gaps with general medical knowledge."
      : `None of the hospital's ${n} current ${n === 1 ? "protocol answers" : "protocols answer"} this question, so no answer is given. This tool doesn't fill gaps with general medical knowledge.`,
  clarifyHeading: (term: string) => `Which medicine do you mean by "${term}"?`,
  clarifyFooter: "Neither meaning was guessed. Nothing has been searched yet.",
  highAlertLead: "High-alert medicine.",
  /** where: "<title> v<version>, page <n>", or "the protocol, page <n>" when the title is unknown. */
  tableCaption: (where: string) => `Dosing table from ${where}, unchanged`,
  highAlertRule: (weight: string) =>
    `Calculate the rate for ${weight} yourself. This tool gives the protocol's rule and never works out a dose. Have a second clinician check the calculation.`,
  conflictHeading: "These two protocols disagree.",
  rateLimitedVisitor: (n: number) => `You've asked ${n} questions in the last hour, the demo limit. Try again later.`,
  rateLimitedVisitorDay: (n: number) => `You've asked ${n} questions in the last 24 hours, the demo limit. Try again tomorrow.`,
  rateLimitedSite: "The demo has reached today's question limit. Try again tomorrow.",
  conflictBody: (topic: string) => `Both are current, and they give different ${topic}, so no single answer is shown.`,
  supersededBanner: (title: string, oldV: string, newV: string, date: string) =>
    `This answer came from an older version. ${title} v${oldV} has been replaced by v${newV} since ${date}. Ask again for the current answer.`,
  outOfScope: "I can only answer from this hospital's protocols.",
  fallback: FALLBACK,
  aiPaused: AI_PAUSED,
  /** The intro above the passages shown instead of an answer, by the server's reason. */
  fallbackIntro: (reason: string): string => (reason === "ai_unavailable" ? AI_PAUSED : FALLBACK),
  backupChecker:
    "The usual safety checker was unavailable, so a backup AI model checked this answer against the protocols. Numbers and quotes were still matched exactly.",
  footerDisclosure: "Synthetic protocols adapted from public Australian guidelines. Not clinically reviewed. Not for clinical use.",
} as const;
