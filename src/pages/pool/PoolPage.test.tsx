import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { en } from "../../shared/i18n/en";
import { fill } from "../../shared/lib/template";
import { renderApp } from "../../test/render";
import { errorResponse, fixtures, http, server, type Schemas } from "../../test/server";

function pool(overview: Schemas["PoolOverview"]) {
  server.use(
    http.get("/api/me", ({ response }) => response(200).json(fixtures.me())),
    http.get("/api/pool/quota", ({ response }) => response(200).json(overview)),
  );
}

const meter = (window: "5h" | "weekly", name: string) =>
  screen.findByRole("meter", { name: fill(en[`pool.meter.${window}`], { name }) });

describe("pool health", () => {
  it("shows each account's 5-hour and weekly use, what others took against their caps, and the status", async () => {
    pool(
      fixtures.poolOverview({
        status: "owner-only",
        sessions: 3,
        accounts: [
          fixtures.poolAccount({ status: "owner-only", sessions: 2 }),
          fixtures.poolAccount({
            key: "b",
            provider: "chatgpt",
            contributor: null,
            status: "unassigned",
            fiveHour: { known: false, used: 0, shared: 0, mine: 0, resetAt: null },
            reportsWeekly: false,
          }),
          fixtures.poolAccount({ key: "c", provider: "openrouter", contributor: "Ada", metered: false, status: "fallback" }),
        ],
      }),
    );
    renderApp("/pool");

    expect(await screen.findByRole("heading", { name: en["page.pool.title"] })).toBeInTheDocument();
    expect(await meter("5h", "Grace Example")).toHaveAttribute("aria-valuenow", "40");
    expect(await meter("weekly", "Grace Example")).toHaveAttribute("aria-valuenow", "20");
    expect(screen.getByText(fill(en["pool.windowUse"], { used: "40%", shared: "30%", cap: 75 }), { exact: false })).toBeInTheDocument();
    expect(screen.getByText(fill(en["pool.windowUse"], { used: "20%", shared: "10%", cap: 25 }), { exact: false })).toBeInTheDocument();
    expect(screen.getAllByText(fill(en["pool.yourUse"], { mine: "10%" }), { exact: false }).length).toBeGreaterThan(0);
    expect(screen.getAllByText(en["pool.status.owner-only"]).length).toBeGreaterThan(0);
    expect(screen.getByText(en["pool.summary.owner-only"], { exact: false })).toBeInTheDocument();
    expect(screen.getByText(fill(en["pool.sessions"], { n: 2 }))).toBeInTheDocument();

    expect(await meter("5h", en["pool.unowned"])).toHaveAttribute("aria-valuetext", en["pool.unreported"]);
    expect(screen.queryByRole("meter", { name: fill(en["pool.meter.weekly"], { name: en["pool.unowned"] }) })).not.toBeInTheDocument();
    expect(screen.getByText(en["pool.status.unassigned"])).toBeInTheDocument();

    expect(screen.getByText(en["pool.unmetered"])).toBeInTheDocument();
    expect(screen.queryByRole("meter", { name: fill(en["pool.meter.5h"], { name: "Ada" }) })).not.toBeInTheDocument();
    // Someone else's account has no controls.
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
  });

  it("lets an owner change what others may use, the weekly cap and a per-user cap", async () => {
    let account = fixtures.poolAccount({ id: "claude-mine", label: "mine@example.com", mine: true, manageable: true });
    const bodies: unknown[] = [];
    server.use(
      http.get("/api/me", ({ response }) => response(200).json(fixtures.me())),
      http.get("/api/pool/quota", ({ response }) => response(200).json(fixtures.poolOverview({ accounts: [account] }))),
      http.get("/api/me/accounts", ({ response }) => response(200).json({ accounts: [fixtures.myAccount(account)] })),
      http.patch("/api/pool/accounts/{accountId}", async ({ params, request, response }) => {
        expect(params.accountId).toBe("claude-mine");
        const body = await request.json();
        bodies.push(body);
        account = {
          ...account,
          isFallback: body.isFallback ?? account.isFallback,
          caps: {
            shared5hCapPct: body.shared5hCapPct ?? account.caps.shared5hCapPct,
            sharedWeeklyCapPct: body.sharedWeeklyCapPct ?? account.caps.sharedWeeklyCapPct,
            perUser5hCapPct: body.clearPerUserCap === true ? null : (body.perUser5hCapPct ?? account.caps.perUser5hCapPct ?? null),
          },
        };
        return response(200).json(account);
      }),
    );
    renderApp("/pool");
    const user = userEvent.setup();

    const h5 = await screen.findByRole("slider", { name: new RegExp(en["pool.caps.shared5h"]) });
    const weekly = screen.getByRole("slider", { name: new RegExp(en["pool.caps.sharedWeekly"]) });
    expect(h5).toHaveValue("75");
    expect(weekly).toHaveValue("25");
    expect(screen.getByText(fill(en["pool.caps.hint"], { h5: 75, weekly: 25 }))).toBeInTheDocument();
    const save = screen.getByRole("button", { name: en["pool.caps.save"] });
    expect(save).toBeDisabled();

    // jsdom does not move a range input on arrow keys; set the value as a drag would.
    fireEvent.change(h5, { target: { value: "60" } });
    fireEvent.change(weekly, { target: { value: "10" } });
    expect(screen.getByText(fill(en["pool.caps.hint"], { h5: 60, weekly: 10 }))).toBeInTheDocument();
    await user.click(screen.getByRole("switch", { name: en["pool.caps.perUserToggle"] }));
    fireEvent.change(screen.getByRole("slider", { name: new RegExp(en["pool.caps.perUser"]) }), { target: { value: "20" } });
    await user.click(save);
    await waitFor(() =>
      expect(bodies).toEqual([{ shared5hCapPct: 60, sharedWeeklyCapPct: 10, perUser5hCapPct: 20 }]),
    );

    // Switching the per-user cap off clears it.
    await user.click(await screen.findByRole("switch", { name: en["pool.caps.perUserToggle"] }));
    await user.click(screen.getByRole("button", { name: en["pool.caps.save"] }));
    await waitFor(() => expect(bodies.at(-1)).toEqual({ clearPerUserCap: true }));

    await user.click(await screen.findByRole("switch", { name: en["pool.fallback.label"] }));
    await waitFor(() => expect(bodies.at(-1)).toEqual({ isFallback: true }));
    await waitFor(() =>
      expect(screen.getByRole("switch", { name: en["pool.fallback.label"] })).toHaveAttribute("aria-checked", "true"),
    );
    // Only an administrator assigns owners.
    expect(screen.queryByRole("combobox", { name: en["pool.owner.label"] })).not.toBeInTheDocument();
  });

  it("lets an administrator assign an owner", async () => {
    const account = fixtures.poolAccount({ id: "codex-spare", label: "spare", provider: "chatgpt", contributor: null,
      manageable: true, status: "unassigned" });
    const bodies: unknown[] = [];
    server.use(
      http.get("/api/me", ({ response }) => response(200).json(fixtures.me({ role: "admin" }))),
      http.get("/api/pool/quota", ({ response }) => response(200).json(fixtures.poolOverview({ accounts: [account] }))),
      http.get("/api/admin/users", ({ response }) =>
        response(200).json([
          fixtures.adminUser({ id: "00000000-0000-4000-8000-000000000011", displayName: "Grace", email: "grace@example.com" }),
          fixtures.adminUser({ id: "00000000-0000-4000-8000-000000000012", displayName: "Robot", kind: "service", email: null }),
        ]),
      ),
      http.patch("/api/pool/accounts/{accountId}", async ({ request, response }) => {
        const body = await request.json();
        bodies.push(body);
        return response(200).json({ ...account, ownerUserId: body.ownerUserId ?? null, contributor: "Grace" });
      }),
    );
    renderApp("/pool");
    const user = userEvent.setup();

    const owner = await screen.findByRole("combobox", { name: en["pool.owner.label"] });
    expect(within(owner).queryByRole("option", { name: "Robot" })).not.toBeInTheDocument();
    await user.selectOptions(owner, "00000000-0000-4000-8000-000000000011");
    await waitFor(() => expect(bodies).toEqual([{ ownerUserId: "00000000-0000-4000-8000-000000000011" }]));
  });

  it("explains a refused change in place, without the server's words", async () => {
    const account = fixtures.poolAccount({ id: "claude-mine", label: "mine", mine: true, manageable: true });
    pool(fixtures.poolOverview({ accounts: [account] }));
    server.use(
      http.get("/api/me/accounts", ({ response }) => response(200).json({ accounts: [fixtures.myAccount(account)] })),
      http.patch("/api/pool/accounts/{accountId}", ({ response }) =>
        response.untyped(errorResponse(404, { code: "not_found", message: "private detail" })),
      ),
    );
    renderApp("/pool");
    const user = userEvent.setup();

    await user.click(await screen.findByRole("switch", { name: en["pool.fallback.label"] }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(en["error.not_found"]);
    expect(alert).not.toHaveTextContent("private detail");
  });

  it("is linked from the navigation", async () => {
    pool(fixtures.poolOverview());
    server.use(http.get("/api/me/tokens", ({ response }) => response(200).json([])));
    renderApp("/pool");
    const nav = await screen.findByRole("navigation", { name: en["nav.label"] });
    expect(within(nav).getByRole("link", { name: en["nav.pool"] })).toHaveAttribute("href", "/pool");
    expect(await screen.findByText(en["pool.empty"])).toBeInTheDocument();
  });

  it("names the account the viewer's sessions are pinned to", async () => {
    pool(
      fixtures.poolOverview({
        sessions: 3,
        accounts: [
          fixtures.poolAccount({ key: "a", contributor: "Ada", sessions: 2, mySessions: 1 }),
          fixtures.poolAccount({ key: "b", contributor: "Grace Example", sessions: 1, mySessions: 0 }),
        ],
      }),
    );
    renderApp("/pool");

    const pinned = (await screen.findByText(en["pool.pinned.title"])).parentElement as HTMLElement;
    expect(within(pinned).getByText("Ada")).toBeInTheDocument();
    expect(within(pinned).queryByText("Grace Example")).not.toBeInTheDocument();
    expect(screen.getByText(fill(en["pool.pinned.here"], { n: 1 }))).toBeInTheDocument();
  });

  it("says so when none of the viewer's sessions is pinned", async () => {
    pool(fixtures.poolOverview({ accounts: [fixtures.poolAccount()] }));
    renderApp("/pool");
    expect(await screen.findByText(en["pool.noPinned"])).toBeInTheDocument();
  });
});

describe("my accounts", () => {
  it("lists the viewer's accounts, disabled ones too, apart from the shared pool", async () => {
    const mine = fixtures.poolAccount({ key: "m", id: "claude-mine", label: "mine@example.com", mine: true, manageable: true });
    pool(fixtures.poolOverview({ accounts: [mine, fixtures.poolAccount({ key: "o", contributor: "Ada" })] }));
    server.use(
      http.get("/api/me/accounts", ({ response }) =>
        response(200).json({
          accounts: [
            fixtures.myAccount(mine),
            fixtures.myAccount(
              fixtures.poolAccount({ key: "d", id: "claude-off", label: "off@example.com", mine: true, manageable: true }),
              { id: "claude-off", disabled: true, status: "disabled" },
            ),
          ],
        }),
      ),
    );
    renderApp("/pool");

    const section = (await screen.findByRole("heading", { name: en["myAccounts.title"] })).closest("section") as HTMLElement;
    expect(await within(section).findByText("mine@example.com")).toBeInTheDocument();
    expect(within(section).getByText("off@example.com")).toBeInTheDocument();
    expect(within(section).getByText(en["myAccounts.disabledHint"])).toBeInTheDocument();
    const shared = screen.getByRole("heading", { name: en["pool.shared.title"] }).closest("section") as HTMLElement;
    expect(within(shared).getByText("Ada", { exact: false })).toBeInTheDocument();
    expect(within(shared).queryByText("mine@example.com")).not.toBeInTheDocument();
  });

  it("disables an account and removes it after a confirmation", async () => {
    const mine = fixtures.poolAccount({ key: "m", id: "claude-mine", label: "mine@example.com", mine: true, manageable: true });
    pool(fixtures.poolOverview({ accounts: [mine] }));
    const patches: unknown[] = [];
    let removed = false;
    server.use(
      http.get("/api/me/accounts", ({ response }) =>
        response(200).json({ accounts: removed ? [] : [fixtures.myAccount(mine)] }),
      ),
      http.patch("/api/me/accounts/{accountId}", async ({ request, response }) => {
        patches.push(await request.json());
        return response(200).json(fixtures.providerAccount({ id: "claude-mine", disabled: true }));
      }),
      http.delete("/api/me/accounts/{accountId}", () => {
        removed = true;
        return new Response(null, { status: 204 });
      }),
    );
    renderApp("/pool");
    const user = userEvent.setup();

    await user.click(await screen.findByRole("switch", { name: en["myAccounts.enabled"] }));
    await waitFor(() => expect(patches).toEqual([{ disabled: true }]));

    await user.click(screen.getByRole("button", { name: fill(en["myAccounts.removeLabel"], { name: "mine@example.com" }) }));
    await user.click(await screen.findByRole("button", { name: en["myAccounts.removeConfirm"] }));
    expect(await screen.findByText(en["myAccounts.empty"])).toBeInTheDocument();
  });

  it("adds a subscription through the sign-in wizard and refuses one another user holds", async () => {
    pool(fixtures.poolOverview());
    server.use(
      http.post("/api/me/accounts/login/start", ({ response }) =>
        response(201).json({ sessionId: "s1", authURL: "https://auth.example.com/x", expiresAt: new Date(Date.now() + 600_000).toISOString() }),
      ),
      http.post("/api/me/accounts/login/complete", ({ response }) =>
        response.untyped(errorResponse(409, { code: "account_exists", message: "taken" })),
      ),
    );
    renderApp("/pool");
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: en["providerLogin.openOwn"] }));
    // The OpenAI-compatible choice is an administrator's.
    expect(screen.queryByRole("option", { name: en["providerLogin.compat"] })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: en["providerLogin.getLink"] }));
    await user.click(await screen.findByRole("button", { name: en["providerLogin.next"] }));
    await user.type(screen.getByLabelText(en["providerLogin.callback"]), "http://localhost/cb?code=x");
    await user.click(screen.getByRole("button", { name: en["providerLogin.complete"] }));
    expect(await screen.findByText(en["error.account_exists"])).toBeInTheDocument();
  });
});
