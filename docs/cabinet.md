# Cabinet and client setup

The cabinet at `/` shows your API keys, available models, usage and any current spend windows. Sign in at `/login` using one of the methods offered by the deployment. A temporary password sends you to `/password` before you can use the cabinet.

## Issue or revoke a key

1. Select **Issue a key** and enter a label that identifies the client or device. Under **Providers**, keep **Everything** or narrow the key with **Claude Code Only**, **Codex Only** or the per-provider checkboxes. Claude is reached through `POST /v1/messages` only, unless you also tick the option to reach it through OpenAI and Gemini formats.
2. Copy the full key from the result. The key list later shows its prefix and activity dates.
3. If a key is lost or compromised, revoke it from the cabinet and issue a new one. Use the replacement in the client.

The fresh secret can be carried to **Connect** from the issue dialog. The UI holds it in memory for the handoff and clears it when the session changes.

A live key's **Providers** button changes its scope later. A scope only narrows access: it never opens a model your policy does not allow.

## Pool health

**Pool** at `/pool` shows every pooled account. Each Claude or ChatGPT subscription has two bars, one for its 5-hour window and one for its weekly window. The faint fill is the window's total use and the bright fill is the part other users took. The line marks how far the owner lets other users go. Under each bar are those figures, your own use when the account is not yours, and when the window resets. Accounts whose vendor reports no quota (third-party API keys) show no bars, and no caps apply to them. Other people's accounts show only the owner's display name.

A box above the accounts names the account or accounts your own sessions are pinned to right now, with how many sessions each holds. The same count shows on that account's card as "Your sessions pinned here". The summary line's total counts everyone's sessions.

The page has two lists. **My accounts** holds the subscriptions you own, disabled ones included. **Shared pool** holds everyone else's.

### My accounts

**Add your subscription** signs a Claude or ChatGPT subscription in under your name, with no administrator. Open the sign-in link in your own browser, sign in to the vendor, and paste the address you land on. If another user already added that subscription, it is refused (`account_exists`) and nothing is stored. Signing in again with your own refreshes its credentials. You can add several subscriptions. Proxy, routing priority and OpenAI-compatible providers stay with administrators.

Each of your accounts shows its pool standing and the vendor's state, with a last error when the vendor reported one. The **Enabled** switch stops it from taking requests, yours or anyone else's, without deleting it. **Remove** deletes the account and its stored sign-in after a confirmation. The sharing caps below apply to each account. You can use the shared pool as well: your own accounts serve you first.

An account's status is what a request of yours would get from it:

- **Available**: it serves you.
- **Your share used**: you reached its per-user cap.
- **Owner only**: other users' share of a window is used up.
- **Exhausted**: the vendor's window is full.
- **Checking quota**: its use is being read. Until then it serves only its owner.
- **No owner**: it serves nobody until an administrator assigns one.
- **Fallback**: a paid account used only when no subscription account has room.

Every account has an owner and serves its owner first. The administrator who adds an account owns it. On an account you own:

- **Others, 5-hour window** (75% by default) caps what all other users together may take of each 5-hour window.
- **Others, weekly window** (25% by default) caps what they may take of the week, so repeated 5-hour bursts cannot use up your week.
- **Cap each other user** adds a per-user part of the 5-hour window.
- **3rd-party fallback** marks a paid account that serves only when no subscription account has room.

You may use your own account until the vendor's window is full. Administrators see these controls on every account, and an **Owner** list to assign or hand it on.

## Connect a client

**Connect** at `/connect` generates copyable settings for Claude Code, omp and curl. With no fresh key supplied it displays a placeholder. Replace it with a key you already have or issue a new one. The gateway address comes from the backend's public API URL.

- Claude Code uses `ANTHROPIC_BASE_URL` and `ANTHROPIC_AUTH_TOKEN`.
- omp uses the Anthropic gateway base and the Codex `/backend-api` base. The snippet uses known providers returned by the available-models query, or shows both blocks when none of those providers is known.
- curl examples list models and submit a chat request. Replace the model placeholder with an ID available to your account.

A `401` calls for checking the key and its status. For a `403`, check whether your account is allowed to use that model. When your model list is empty, check the cabinet notice and ask an administrator to review model access and prices.

## Usage and limits

Use the 24-hour, 7-day or 30-day view to see token consumption. If cost visibility is enabled, switch to USD to see estimated cost, input and output charges, cache charges, net savings and any unpriced tokens. When both your own accounts and the pool served requests in the period, the card splits the totals into **My accounts** (an account you own), **Borrowed pool** (another user's account) and **Unowned** (no owner, or the account is gone), and a filter narrows the chart and table to one of them. The owner is the account's current owner, so a reassigned account moves its past usage with it. The **Spend limits** card shows progress and reset timing when limits apply. See [spend limits](spend-limits.md).

Implementation references are the [cabinet](../src/pages/cabinet/CabinetPage.tsx), [connect page](../src/pages/connect/ConnectPage.tsx) and [snippet generator](../src/pages/connect/snippets.ts).
