import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { poolQuery, type PoolAccount, type PoolStatus, type PoolWindow } from "../../entities/pool/pool";
import { quotaReset } from "../../entities/provider/quotaReset";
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
  const now = useNow();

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
          {pool.data.accounts.length === 0 ? (
            <EmptyState title={t("pool.empty")} />
          ) : (
            <ul className={styles.grid}>
              {pool.data.accounts.map((account) => (
                <li key={account.key}>
                  <AccountCard account={account} now={now} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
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

function AccountCard({ account, now }: { account: PoolAccount; now: number }) {
  const t = useT();
  const title = account.label ?? account.contributor ?? t("pool.unowned");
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
        {account.sessions > 0 && <p className={styles.dim}>{fill(t("pool.sessions"), { n: account.sessions })}</p>}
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
