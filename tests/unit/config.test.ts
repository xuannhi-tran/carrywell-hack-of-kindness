import { describe, expect, it } from "vitest";
import { getEnv } from "@/lib/config/env";
import { getConfig, loadPrompt } from "@/lib/config/config";

const validEnv = {
  DATABASE_URL: "postgres://postgres:postgres@localhost:54329/carrywell",
  DEMO_PASSCODE: "test-passcode",
  SESSION_SECRET: "x".repeat(32),
};

describe("getEnv", () => {
  it("throws an error naming DATABASE_URL when it is missing", () => {
    expect(() => getEnv({ ...validEnv, DATABASE_URL: undefined })).toThrow(/DATABASE_URL/);
  });

  it("coerces ANSWERS_ENABLED to a boolean and defaults STORAGE_MODE to local", () => {
    const env = getEnv({ ...validEnv, ANSWERS_ENABLED: "false" });
    expect(env.ANSWERS_ENABLED).toBe(false);
    expect(env.STORAGE_MODE).toBe("local");
    expect(env.CONFIG_VERSION).toBe("v1");
  });

  it("rejects an unknown STORAGE_MODE", () => {
    expect(() => getEnv({ ...validEnv, STORAGE_MODE: "s3" })).toThrow(/STORAGE_MODE/);
  });
});

describe("getConfig", () => {
  it("pins Jev to jev-1.14.0", () => {
    expect(getConfig().jev.model).toBe("jev-1.14.0");
  });

  it("uses RRF k = 60", () => {
    expect(getConfig().retrieval.rrf_k).toBe(60);
  });

  it("caps questions at 1000 characters", () => {
    expect(getConfig().limits.question_max_chars).toBe(1000);
  });

  it("reports its version", () => {
    expect(getConfig().version).toBe("v1");
  });
});

describe("loadPrompt", () => {
  it("rejects names that are not plain prompt ids", () => {
    expect(() => loadPrompt("../secrets")).toThrow();
  });
});
