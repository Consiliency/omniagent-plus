import { describe, expect, it } from "vitest";

import {
  loadAllRateLimitFixtures,
  loadHarnessFixtureCatalogs,
  loadNegativeFixtureCatalogs,
  loadProviderFixtureCatalogs,
  loadUnknownFixtureCatalogs,
} from "./fixtures.js";

describe("fixture loader", () => {
  it("loads the full provider and harness corpus", () => {
    const providerCatalogs = loadProviderFixtureCatalogs();
    expect(providerCatalogs.map((catalog) => catalog.family)).toEqual([
      "anthropic-api",
      "generic-openai-compatible",
      "google-api",
      "minimax",
      "openai-api",
      "zai",
    ]);
    expect(providerCatalogs[0]?.fixtures[0]).toBeTruthy();
    expect(loadHarnessFixtureCatalogs().map((catalog) => catalog.family)).toEqual([
      "claude-code",
      "codex",
      "gemini-antigravity",
      "opencode",
      "pi",
    ]);
    expect(loadNegativeFixtureCatalogs()).toHaveLength(1);
    expect(loadUnknownFixtureCatalogs()).toHaveLength(1);
    expect(loadAllRateLimitFixtures().length).toBeGreaterThan(10);
  });
});
