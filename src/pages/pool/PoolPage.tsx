import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import {
  myAccountsQuery,
  poolAccountName,
  poolQuery,
  type MyAccount,
  type PoolAccount,
  type PoolStatus,
  type PoolWindow,
} from "../../entities/pool/pool";
import { quotaReset } from "../../entities/provider/quotaReset";
import { MyAccountControls } from "../../features/my-account/MyAccountControls";
import { AddOwnAccount } from "../../features/provider-login/ProviderLogin";
import { ShareControl } from "../../features/pool-share/ShareControl";
import { useErrorMessage, useLang, useT, type MessageKey } from "../../shared/i18n";
import { fill } from "../../shared/lib/template";
import { Badge, Card, EmptyState, Spinner } from "../../shared/ui";
import styles from "./PoolPage.module.css";

const STATUS_KEYS: Record<PoolStatus, MessageKey> = {
  available: "pool.status.available",
  capped: "pool.status.capped",
  "owner-only": "pool.status.owner-only",
  exhausted: "pool.status.exhausted",
  pending: "pool.status.pending",
  unassigned: "pool.status.unassigned",
  fallback: "pool.status.fallback",
};

const STATUS_TONES: Record<PoolStatus, "accent" | "neutral" | "muted"> = {
  available: "accent",
  capped: "neutral",
  "owner-only": "neutral",
  exhausted: "muted",
  pending: "muted",
  unassigned: "muted",
  fallback: "neutral",
};

/** Ticks every 30 s, so reset countdowns move between refetches. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** The shared pool's health: every account's 5-hour and weekly windows against what its owner shares. */
export function PoolPage() {
  const t = useT();
  const errorMessage = useErrorMessage();
  const pool = useQuery(poolQuery);
  const mine = useQuery(myAccountsQuery);
  const now = useNow();
  // The caller's own accounts have their own section, with the controls.
  const others = pool.data?.accounts.filter((account) => !account.mine) ?? [];

  return (
    <>
      <h1>{t("page.pool.title")}</h1>
      {pool.isPending ? (
        <Spinner label={t("app.loading")} />
      ) : pool.isError ? (
        <p role="alert">{errorMessage(pool.error)}</p>
      ) : (
        <>
          <p className={styles.summary}>
            <Badge tone={STATUS_TONES[pool.data.status]}>{t(STATUS_KEYS[pool.data.status])}</Badge>{" "}
            {t(`pool.summary.${pool.data.status}`)}{" "}
            {fill(t("pool.sessions"), { n: pool.data.sessions })}
          </p>
          <PinnedSessions accounts={pool.data.accounts} />

          <section aria-labelledby="my-accounts-title" className={styles.section}>
            <div className={styles.sectionHead}>
              <h2 id="my-accounts-title">{t("myAccounts.title")}</h2>
              <AddOwnAccount />
            </div>
            <p className={styles.dim}>{t("myAccounts.intro")}</p>
            {mine.isPending ? (
              <Spinner label={t("app.loading")} />
            ) : mine.isError ? (
              <p role="alert">{errorMessage(mine.error)}</p>
            ) : mine.data.accounts.length === 0 ? (
              <EmptyState title={t("myAccounts.empty")} />
            ) : (
              <ul className={styles.grid}>
                {mine.data.accounts.map((account) => (
                  <li key={account.id}>
                    <MyAccountCard account={account} now={now} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="shared-accounts-title" className={styles.section}>
            <h2 id="shared-accounts-title">{t("pool.shared.title")}</h2>
            {others.length === 0 ? (
              <EmptyState title={t("pool.empty")} />
            ) : (
              <ul className={styles.grid}>
                {others.map((account) => (
                  <li key={account.key}>
                    <AccountCard account={account} now={now} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </>
  );
}

/** Which accounts the caller's own sessions are pinned to right now. */
function PinnedSessions({ accounts }: { accounts: PoolAccount[] }) {
  const t = useT();
  const pinned = accounts.filter((account) => account.mySessions > 0);
  if (pinned.length === 0) return <p className={styles.dim}>{t("pool.noPinned")}</p>;
  return (
    <div className={styles.pinned}>
      <h2 className={styles.pinnedTitle}>{t("pool.pinned.title")}</h2>
      <ul className={styles.pinnedList}>
        {pinned.map((account) => (
          <li key={account.key}>
            <span className={styles.provider}>{account.provider}</span>{" "}
            <strong>{poolAccountName(account) ?? t("pool.unowned")}</strong>
            {account.mine && <> · {t("pool.pinned.yours")}</>} · {fill(t("pool.pinned.sessions"), { n: account.mySessions })}
          </li>
        ))}
      </ul>
    </div>
  );
}

const clamp = (ratio: number) => Math.min(1, Math.max(0, ratio));

/**
 * One quota window: the whole bar is the window, the dim fill its total use,
 * the bright fill the part other users took, and the line the cap on that part.
 */
function WindowBar({
  name,
  window,
  capPct,
  mine,
  now,
}: {
  name: string;
  window: PoolWindow;
  capPct: number;
  mine: boolean;
  now: number;
}) {
  const t = useT();
  const [lang] = useLang();
  const percent = new Intl.NumberFormat(lang, { style: "percent", maximumFractionDigits: 0 });
  const used = clamp(window.used);
  const shared = clamp(window.shared);
  return (
    <div className={styles.window}>
      <span
        role="meter"
        aria-label={name}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(used * 100)}
        aria-valuetext={window.known ? percent.format(used) : t("pool.unreported")}
        className={styles.bar}
      >
        <span className={styles.fill} style={{ width: `${used * 100}%` }} />
        <span className={styles.shared} style={{ width: `${shared * 100}%` }} />
        <span
          className={styles.cap}
          style={{ left: `${capPct}%` }}
          title={fill(t("pool.capMarker"), { pct: capPct })}
        />
      </span>
      <p className={styles.numbers}>
        <span>
          {window.known
            ? fill(t("pool.windowUse"), { used: percent.format(used), shared: percent.format(shared), cap: capPct })
            : t("pool.unreported")}
          {!mine && window.mine > 0 && <> · {fill(t("pool.yourUse"), { mine: percent.format(clamp(window.mine)) })}</>}
        </span>
        {window.known && window.resetAt != null && <span>{quotaReset(window.resetAt, now, lang, t)}</span>}
      </p>
    </div>
  );
}

function AccountCard({ account, now, footer }: { account: PoolAccount; now: number; footer?: ReactNode }) {
  const t = useT();
  const title = poolAccountName(account) ?? t("pool.unowned");
  return (
    <Card
      title={
        <span className={styles.title}>
          <span className={styles.provider}>{account.provider}</span> {title}
        </span>
      }
      actions={<Badge tone={STATUS_TONES[account.status]}>{t(STATUS_KEYS[account.status])}</Badge>}
    >
      <div className={styles.body}>
        {footer}
        {account.contributor != null && account.label != null && (
          <p className={styles.dim}>{fill(t("pool.contributor"), { name: account.contributor })}</p>
        )}
        {account.mine && <p className={styles.dim}>{t("pool.mine")}</p>}
        {account.metered ? (
          <>
            <h3 className={styles.windowName}>{t("pool.window.5h")}</h3>
            <WindowBar
              name={fill(t("pool.meter.5h"), { name: title })}
              window={account.fiveHour}
              capPct={account.caps.shared5hCapPct}
              mine={account.mine}
              now={now}
            />
            {account.reportsWeekly && (
              <>
                <h3 className={styles.windowName}>{t("pool.window.weekly")}</h3>
                <WindowBar
                  name={fill(t("pool.meter.weekly"), { name: title })}
                  window={account.weekly}
                  capPct={account.caps.sharedWeeklyCapPct}
                  mine={account.mine}
                  now={now}
                />
              </>
            )}
            {account.caps.perUser5hCapPct != null && (
              <p className={styles.dim}>{fill(t("pool.perUserCap"), { pct: account.caps.perUser5hCapPct })}</p>
            )}
          </>
        ) : (
          <p className={styles.dim}>{t("pool.unmetered")}</p>
        )}
        {account.mySessions > 0 && (
          <p className={styles.pinnedHere}>{fill(t("pool.pinned.here"), { n: account.mySessions })}</p>
        )}
        {account.sessions > account.mySessions && (
          <p className={styles.dim}>{fill(t("pool.sessions"), { n: account.sessions - account.mySessions })}</p>
        )}
        {account.manageable && account.id != null && (
          <ShareControl
            key={`${account.id}:${JSON.stringify(account.caps)}:${account.ownerUserId ?? ""}`}
            account={{ ...account, id: account.id }}
          />
        )}
      </div>
    </Card>
  );
}

/** An account the caller owns: its pool standing, the vendor's state, and the controls to change it. */
function MyAccountCard({ account, now }: { account: MyAccount; now: number }) {
  const t = useT();
  const name = account.label ?? account.email ?? account.provider;
  const problem = account.status === "error" && account.lastError != null;
  return (
    <AccountCard
      now={now}
      account={{ ...account.pool, id: account.pool.id ?? account.id, label: account.pool.label ?? name }}
      footer={
        <>
          <MyAccountControls account={account} name={name} />
          {account.disabled && <p className={styles.dim}>{t("myAccounts.disabledHint")}</p>}
          {problem && <p role="alert">{fill(t("myAccounts.error"), { error: account.lastError ?? "" })}</p>}
        </>
      }
    />
  );
}
