// Page image → structured markdown (spec §6 step 3), guarded so the vision model can
// never change a number: every quantity must exist in the page's own text layer.
import { asRetryable, openai, responseText } from "@/lib/ai/openai";
import { retryOnce } from "@/lib/ai/timeout";
import { getConfig, loadPrompt } from "@/lib/config/config";
import { extractQuantities, sameQuantity } from "@/lib/safety/numbers";

export type PageMarkdownFn = (img: Buffer, opts: { diagram: boolean; text: string }) => Promise<string>;

export function numberGuard(markdown: string, extractedText: string): boolean {
  const onPage = extractQuantities(extractedText);
  return extractQuantities(markdown).every((q) => onPage.some((p) => sameQuantity(p, q)));
}

/** Flowchart pages: little text, or a flowchart heading. */
export function looksLikeDiagram(text: string): boolean {
  const n = text.trim().length;
  return /flowchart/i.test(text) || (n > 0 && n < getConfig().ingest.diagram_max_chars);
}

export const visionPageMarkdown: PageMarkdownFn = async (img, { diagram, text }) => {
  const cfg = getConfig();
  const res = await retryOnce(() =>
    asRetryable(() =>
      openai().responses.create({
        model: diagram ? cfg.models.vision_diagram : cfg.models.small,
        reasoning: { effort: diagram ? "low" : cfg.models.small_effort },
        instructions: loadPrompt(diagram ? "flowchart" : "page-markdown"),
        input: [
          {
            role: "user",
            content: [
              { type: "input_text", text: `Text layer of this page (for spelling and numbers):\n${text}` },
              { type: "input_image", image_url: `data:image/png;base64,${img.toString("base64")}`, detail: "high" },
            ],
          },
        ],
      }),
    ),
  );
  return responseText(res).trim();
};
