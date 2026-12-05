import { HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { createOpenApiHttp } from "openapi-msw";
import type { ErrorBody } from "../shared/api/client";
import type { components, paths } from "../shared/api/schema";

/** MSW's `http`, typed by the contract: an unknown path or a wrong body fails the type check. */
export const http = createOpenApiHttp<paths>({ baseUrl: location.origin });

/**
 * Tests register handlers per case with `server.use(...)`; unmatched requests
 * fail. The standing answers: the deployment's config (costs hidden from users),
 * the signed-in user may use some models and has no spend limits, which every
 * cabinet and connect screen asks, the administrator's config, and the default
 * reasoning levels every OpenAI-compatible form asks. A test about any of them
 * overrides it.
 */
export const server = setupServer(
  http.get("/api/config", ({ response }) => response(200).json(fixtures.config())),
  http.get("/api/me/models", ({ response }) =>
    response(200).json({ providers: [{ name: "claude", models: ["claude-sonnet-5"] }] }),
  ),
  http.get("/api/me/accounts", ({ response }) => response(200).json({ accounts: [] })),
  http.get("/api/me/limits", ({ response }) => response(200).json(fixtures.myLimits())),
  http.get("/api/admin/config", ({ response }) => response(200).json({ costsVisible: false, maskUnknownErrors: true })),
  http.get("/api/admin/settings", ({ response }) => response(200).json({
    yaml: "routing:\n  session-affinity: true\n",
    fields: { proxyURL: "", requestRetry: 3, maxRetryInterval: 30, sessionAffinity: true },
  })),
  http.get("/api/admin/providers/compat/defaults", ({ response }) => response(200).json(fixtures.compatDefaults())),
);

/**
 * An `Error` response for statuses the contract states once, as a convention
 * (401, 403 `password_change_required`), rather than per operation.
 */
export function errorResponse(status: number, body: ErrorBody) {
  return HttpResponse.json(body, { status });
}

export type Schemas = components["schemas"];

export const fixtures = {
  /** A deployment that keeps costs from users, as it does by default. */
  config: (overrides: Partial<Schemas["Config"]> = {}): Schemas["Config"] => ({
    apiBaseURL: "https://llm.example.com",
    costsVisible: false,
    ...overrides,
  }),
  me: (overrides: Partial<Schemas["Me"]> = {}): Schemas["Me"] => ({
    id: "00000000-0000-4000-8000-000000000001",
    kind: "human",
    displayName: "Ada Example",
    email: "ada@example.com",
    role: "user",
    restricted: false,
    policy: ["chatgpt:*"],
    policySource: "local",
    ...overrides,
  }),
  token: (overrides: Partial<Schemas["Token"]> = {}): Schemas["Token"] => ({
    id: "00000000-0000-4000-8000-0000000000a1",
    label: "laptop",
    prefix: "sk-a1b2",
    createdAt: "2026-09-01T09:00:00Z",
    lastUsedAt: "2026-09-20T15:30:00Z",
    revokedAt: null,
    providers: ["claude", "codex", "gemini", "third_party"],
    ...overrides,
  }),
  /** Usage with no requests in the period. */
  usage: (overrides: Partial<Schemas["Usage"]> = {}): Schemas["Usage"] => ({
    from: "2026-09-22T10:00:00Z",
    to: "2026-09-23T10:00:00Z",
    bucket: "hour",
    totals: {
      requests: 0,
      tokensTotal: 0,
      cost: { totalUSD: 0, inputUSD: 0, outputUSD: 0, cacheReadUSD: 0, cacheWriteUSD: 0, cacheSavingsUSD: 0, unpricedTokens: 0 },
    },
    points: [],
    ...overrides,
  }),
  adminUser: (overrides: Partial<Schemas["AdminUser"]> = {}): Schemas["AdminUser"] => ({
    id: "00000000-0000-4000-8000-0000000000b1",
    kind: "human",
    displayName: "Grace Example",
    email: "grace@example.com",
    role: "user",
    status: "active",
    policy: ["claude:*"],
    policySource: "local",
    mustChangePassword: false,
    signIn: ["password"],
    lastSeenAt: "2026-09-22T08:00:00Z",
    createdAt: "2026-08-01T09:00:00Z",
    ...overrides,
  }),
  /**
   * A Claude account in the pool, 40% through its 5-hour window (others 30%,
   * the viewer 10%) and 20% through its week; the viewer owns nothing.
   */
  poolAccount: (overrides: Partial<Schemas["PoolAccount"]> = {}): Schemas["PoolAccount"] => ({
    key: "a1b2c3d4e5f6",
    provider: "claude",
    contributor: "Grace Example",
    mine: false,
    manageable: false,
    caps: { shared5hCapPct: 75, sharedWeeklyCapPct: 25, perUser5hCapPct: null },
    isFallback: false,
    metered: true,
    fiveHour: { known: true, used: 0.4, shared: 0.3, mine: 0.1, resetAt: "2026-09-22T14:00:00Z" },
    weekly: { known: true, used: 0.2, shared: 0.1, mine: 0.05, resetAt: "2026-09-25T09:00:00Z" },
    reportsWeekly: true,
    status: "available",
    sessions: 0,
    mySessions: 0,
    ...overrides,
  }),
  /** An account the viewer owns, as "My accounts" lists it, with its pool standing. */
  myAccount: (pool: Schemas["PoolAccount"], overrides: Partial<Schemas["MyAccount"]> = {}): Schemas["MyAccount"] => ({
    id: pool.id ?? "claude-mine",
    provider: pool.provider,
    label: pool.label ?? null,
    email: "mine@example.com",
    disabled: false,
    status: "active",
    lastError: null,
    lastRefreshedAt: "2026-09-22T11:00:00Z",
    pool,
    ...overrides,
  }),
  poolOverview: (overrides: Partial<Schemas["PoolOverview"]> = {}): Schemas["PoolOverview"] => ({
    accounts: [],
    status: "available",
    sessions: 0,
    asOf: "2026-09-22T12:00:00Z",
    ...overrides,
  }),
  providerAccount: (overrides: Partial<Schemas["ProviderAccount"]> = {}): Schemas["ProviderAccount"] => ({
    id: "claude-ops@example.com",
    provider: "claude",
    label: "ops",
    email: "ops@example.com",
    status: "active",
    disabled: false,
    priority: 0,
    proxy: { mode: "inherit" },
    lastError: null,
    lastRefreshedAt: "2026-09-23T07:00:00Z",
    quota: [{ window: "5h", usedRatio: 0.4, resetAt: "2026-09-23T12:00:00Z", observedAt: "2026-09-23T09:00:00Z" }],
    ...overrides,
  }),
  /** The server's default reasoning levels: every level upstream knows except `auto`. */
  compatDefaults: (): Schemas["CompatDefaults"] => ({
    reasoningLevels: ["none", "minimal", "low", "medium", "high", "xhigh", "max"],
  }),
  catalog: (): Schemas["Catalog"] => ({
    providers: [
      { name: "claude", models: ["claude-sonnet-5", "claude-opus-5"] },
      { name: "chatgpt", models: ["gpt-6"] },
    ],
  }),
  /** Limits inherited from empty defaults: nothing in force. */
  spendLimits: (overrides: Partial<Schemas["SpendLimits"]> = {}): Schemas["SpendLimits"] => ({
    mode: "default",
    custom: [],
    windows: [],
    ...overrides,
  }),
  /** A rule's window with none live: nothing spent, the next request opens one. */
  spendWindow: (overrides: Partial<Schemas["SpendWindow"]> = {}): Schemas["SpendWindow"] => ({
    windowMinutes: 120,
    amountUsd: 10,
    spentUsd: 0,
    spentPercent: 0,
    startedAt: null,
    resetsAt: null,
    exhausted: false,
    ...overrides,
  }),
  /** The user's own limits: nothing in force. */
  myLimits: (overrides: Partial<Schemas["MySpendLimits"]> = {}): Schemas["MySpendLimits"] => ({
    windows: [],
    ...overrides,
  }),
  /** The user's window with none live, as seen while costs are hidden: no dollars. */
  mySpendWindow: (overrides: Partial<Schemas["MySpendWindow"]> = {}): Schemas["MySpendWindow"] => ({
    windowMinutes: 120,
    spentPercent: 0,
    startedAt: null,
    resetsAt: null,
    exhausted: false,
    ...overrides,
  }),
};
