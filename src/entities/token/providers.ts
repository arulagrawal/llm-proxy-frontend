import type { components } from "../../shared/api/schema";

export type TokenProvider = components["schemas"]["TokenProvider"];

/** The provider classes a key can reach, in display order. */
export const PROVIDER_CLASSES = ["claude", "codex", "gemini", "third_party"] as const satisfies readonly TokenProvider[];

/** Also lets a key reach Claude through OpenAI and Gemini request formats; not a class itself. */
export const CLAUDE_TRANSLATED = "claude_translated" satisfies TokenProvider;

/** One-click scopes for the common single-tool keys. */
export const PROVIDER_PRESETS = {
  all: [...PROVIDER_CLASSES],
  claudeCode: ["claude"],
  codex: ["codex"],
} as const satisfies Record<string, readonly TokenProvider[]>;

export type ProviderPreset = keyof typeof PROVIDER_PRESETS;

/** Whether `providers` names at least one class: the server refuses a key that reaches nothing. */
export function reachesAnything(providers: readonly TokenProvider[]): boolean {
  return providers.some((p) => p !== CLAUDE_TRANSLATED);
}

/** Whether the selection is exactly the preset's, translation aside. */
export function matchesPreset(providers: readonly TokenProvider[], preset: ProviderPreset): boolean {
  const classes: readonly TokenProvider[] = providers.filter((p) => p !== CLAUDE_TRANSLATED);
  const want: readonly TokenProvider[] = PROVIDER_PRESETS[preset];
  return classes.length === want.length && want.every((p) => classes.includes(p));
}

/** Toggles one class on or off; dropping Claude also drops its translation. */
export function toggleProvider(providers: readonly TokenProvider[], provider: TokenProvider): TokenProvider[] {
  if (providers.includes(provider)) {
    return providers.filter((p) => p !== provider && !(provider === "claude" && p === CLAUDE_TRANSLATED));
  }
  return [...providers, provider];
}
