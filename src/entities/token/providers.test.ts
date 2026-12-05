import { describe, expect, it } from "vitest";
import { matchesPreset, reachesAnything, toggleProvider } from "./providers";

describe("token providers", () => {
  it("needs a class, not only the translation", () => {
    expect(reachesAnything(["claude_translated"])).toBe(false);
    expect(reachesAnything(["codex"])).toBe(true);
  });

  it("matches presets regardless of order and translation", () => {
    expect(matchesPreset(["claude", "claude_translated"], "claudeCode")).toBe(true);
    expect(matchesPreset(["third_party", "gemini", "codex", "claude"], "all")).toBe(true);
    expect(matchesPreset(["codex", "claude"], "codex")).toBe(false);
  });

  it("drops the translation with Claude", () => {
    expect(toggleProvider(["claude", "claude_translated", "codex"], "claude")).toEqual(["codex"]);
    expect(toggleProvider(["codex"], "gemini")).toEqual(["codex", "gemini"]);
  });
});
