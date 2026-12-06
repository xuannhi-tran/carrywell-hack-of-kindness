import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { JevUnavailableError } from "@/lib/ai/jev";
import { jevOrBackup } from "@/lib/protocols/checks";
import { RESPONSES_URL, responsesBody, testCtx } from "../helpers/openai";

const JEV = "https://api.typesafe.ai/v1/systemone";
const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const jevSays = (p: number) => server.use(http.post(JEV, () => HttpResponse.json({ model: "jev-1.14.0", answers: { q: { noul: p } } })));
const jevDown = () => server.use(http.post(JEV, () => new HttpResponse(null, { status: 503 })));
function backupSays(verdict: "yes" | "no", bodies: unknown[] = []) {
  server.use(
    http.post(RESPONSES_URL, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json(responsesBody({ verdict }));
    }),
  );
  return bodies;
}
const notices = (ctx: ReturnType<typeof testCtx>) => ctx.events.filter((e) => e.type === "notice");

describe("jevOrBackup", () => {
  it("uses Jev when Jev answers, and says nothing", async () => {
    jevSays(0.9);
    const ctx = testCtx();
    await expect(jevOrBackup("state", "Is it?", { timeoutMs: 1000 }, ctx)).resolves.toEqual({ p: 0.9, by: "jev" });
    expect(notices(ctx)).toEqual([]);
  });

  it("asks the backup model when Jev is down, and tells the doctor once", async () => {
    jevDown();
    backupSays("yes");
    const ctx = testCtx();
    await expect(jevOrBackup("state", "Is it?", { timeoutMs: 1000 }, ctx)).resolves.toEqual({ p: 1, by: "backup" });
    await jevOrBackup("state 2", "Is it?", { timeoutMs: 1000 }, ctx);
    expect(notices(ctx)).toEqual([{ type: "notice", data: { kind: "backup_checker" } }]);
  });

  it("reads a backup 'no' as a zero", async () => {
    jevDown();
    backupSays("no");
    await expect(jevOrBackup("state", "Is it?", { timeoutMs: 1000 }, testCtx())).resolves.toEqual({ p: 0, by: "backup" });
  });

  it("sends the backup the same question and text, to the small model", async () => {
    jevDown();
    const bodies = backupSays("yes") as { model: string; input: string }[];
    await jevOrBackup("Quote: give 0.5 mg", "Is the sentence fully supported?", { timeoutMs: 1000 }, testCtx());
    expect(bodies[0].model).toBe("gpt-5-mini");
    expect(JSON.parse(bodies[0].input)).toEqual({ question: "Is the sentence fully supported?", text: "Quote: give 0.5 mg" });
  });

  it("throws JevUnavailableError when the backup fails too", async () => {
    jevDown();
    server.use(http.post(RESPONSES_URL, () => new HttpResponse(null, { status: 500 })));
    await expect(jevOrBackup("state", "Is it?", { timeoutMs: 1000 }, testCtx())).rejects.toBeInstanceOf(JevUnavailableError);
  });
});
