import { http, HttpResponse, delay } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import fixture from "../fixtures/jev/noul-0.83.json";
import { JevUnavailableError, jevMany, jevNoul } from "@/lib/ai/jev";
import { TimeoutError, withTimeout } from "@/lib/ai/timeout";

const JEV = "https://api.typesafe.ai/v1/systemone";
const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("jevNoul", () => {
  it("sends the pinned model and returns the noul probability", async () => {
    let body: unknown;
    server.use(
      http.post(JEV, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(fixture);
      }),
    );
    await expect(jevNoul("passage text", "Is this relevant?")).resolves.toBe(0.83);
    expect(body).toMatchObject({
      model: "jev-1.14.0",
      state: "passage text",
      questions: { q: { type: "noul", instructions: "Is this relevant?" } },
    });
  });

  it("retries once after a 429 and returns the second answer", async () => {
    let calls = 0;
    server.use(
      http.post(JEV, () => {
        calls += 1;
        return calls === 1 ? new HttpResponse(null, { status: 429 }) : HttpResponse.json(fixture);
      }),
    );
    await expect(jevNoul("s", "q")).resolves.toBe(0.83);
    expect(calls).toBe(2);
  });

  it("throws JevUnavailableError after two 429s", async () => {
    server.use(http.post(JEV, () => new HttpResponse(null, { status: 429 })));
    await expect(jevNoul("s", "q")).rejects.toBeInstanceOf(JevUnavailableError);
  });

  it("pauses Jev after an out-of-credit 402 and stops calling it", async () => {
    let calls = 0;
    server.use(
      http.post(JEV, () => {
        calls += 1;
        return new HttpResponse(null, { status: 402 });
      }),
    );
    await expect(jevNoul("s", "q")).rejects.toBeInstanceOf(JevUnavailableError);
    expect(calls).toBe(1);
    await expect(jevNoul("s", "q")).rejects.toBeInstanceOf(JevUnavailableError);
    expect(calls).toBe(1);
  });

  it("pauses Jev after it fails three calls in a row, whatever the error", async () => {
    let calls = 0;
    server.use(
      http.post(JEV, () => {
        calls += 1;
        return new HttpResponse(null, { status: 500 });
      }),
    );
    for (let i = 0; i < 3; i++) await expect(jevNoul("s", "q")).rejects.toBeInstanceOf(JevUnavailableError);
    const before = calls;
    await expect(jevNoul("s", "q")).rejects.toBeInstanceOf(JevUnavailableError);
    expect(calls).toBe(before);
  });

  it("throws JevUnavailableError on a malformed response", async () => {
    server.use(http.post(JEV, () => HttpResponse.json({ model: "jev-1.14.0", answers: {} })));
    await expect(jevNoul("s", "q")).rejects.toBeInstanceOf(JevUnavailableError);
  });
});

describe("jevMany", () => {
  it("never has more than 8 requests in flight", async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    server.use(
      http.post(JEV, async () => {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await delay(15);
        inFlight -= 1;
        return HttpResponse.json(fixture);
      }),
    );
    const items = Array.from({ length: 30 }, (_, i) => ({ state: `passage ${i}` }));
    const out = await jevMany(items, "q");
    expect(out).toHaveLength(30);
    expect(maxInFlight).toBeLessThanOrEqual(8);
    expect(maxInFlight).toBeGreaterThan(1);
  });
});

describe("withTimeout", () => {
  it("rejects with TimeoutError after the given ms", async () => {
    vi.useFakeTimers();
    try {
      const pending = withTimeout(new Promise(() => {}), 4000, "rewrite");
      const assertion = expect(pending).rejects.toBeInstanceOf(TimeoutError);
      await vi.advanceTimersByTimeAsync(4000);
      await assertion;
    } finally {
      vi.useRealTimers();
    }
  });

  it("resolves when the promise wins", async () => {
    await expect(withTimeout(Promise.resolve(7), 1000, "x")).resolves.toBe(7);
  });
});
