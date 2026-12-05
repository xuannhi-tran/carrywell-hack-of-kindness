// Contextual header per chunk (spec §6 step 6): "<Title> v<ver> › <section> › <topic>".
import { asRetryable, openai, responseText } from "@/lib/ai/openai";
import { retryOnce } from "@/lib/ai/timeout";
import { getConfig, loadPrompt } from "@/lib/config/config";

export interface HeaderInput {
  title: string;
  version: string;
  heading: string;
  displayMd: string;
}

export type ContextHeaderFn = (o: HeaderInput) => Promise<string>;

const fallback = (o: HeaderInput) => `${o.title} v${o.version} › ${o.heading}`;

export const modelContextHeader: ContextHeaderFn = async (o) => {
  const cfg = getConfig();
  try {
    const res = await retryOnce(() =>
      asRetryable(() =>
        openai().responses.create({
          model: cfg.models.small,
          reasoning: { effort: cfg.models.small_effort },
          instructions: loadPrompt("context-header"),
          input: JSON.stringify({ title: o.title, version: o.version, heading: o.heading, passage: o.displayMd.slice(0, 2000) }),
        }),
      ),
    );
    const line = responseText(res).split("\n")[0].trim();
    // Must start with the exact title and version, or we use the plain form.
    return line.startsWith(`${o.title} v${o.version} › `) ? line : fallback(o);
  } catch {
    return fallback(o);
  }
};
