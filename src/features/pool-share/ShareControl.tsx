import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import { DEFAULT_PER_USER_PCT, myAccountsQuery, poolQuery, type PoolAccount } from "../../entities/pool/pool";
import { adminUsersQuery } from "../../entities/user/adminUsers";
import { useMe } from "../../entities/user/me";
import { client, unwrap } from "../../shared/api/client";
import type { components } from "../../shared/api/schema";
import { useErrorMessage, useT } from "../../shared/i18n";
import { fill } from "../../shared/lib/template";
import { Button, Select, Toggle } from "../../shared/ui";
import styles from "./ShareControl.module.css";

type Update = components["schemas"]["PoolAccountUpdate"];

function Slider({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  disabled: boolean;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label} <output htmlFor={id}>{value}%</output>
      </label>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={5}
        value={value}
        disabled={disabled}
        className={styles.slider}
        aria-valuetext={`${value}%`}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

/**
 * An owner's controls for one account: how much of its 5-hour and weekly
 * windows other users may take together, optionally how much each one may,
 * and whether it is a paid fallback. An administrator may also hand it to
 * another owner. Shown only when `manageable`.
 */
export function ShareControl({ account }: { account: PoolAccount & { id: string } }) {
  const t = useT();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const me = useMe();
  const isAdmin = me.data?.role === "admin";
  const users = useQuery({ ...adminUsersQuery, enabled: isAdmin });

  const saved = account.caps;
  const [h5, setH5] = useState(saved.shared5hCapPct);
  const [weekly, setWeekly] = useState(saved.sharedWeeklyCapPct);
  const [perUserOn, setPerUserOn] = useState(saved.perUser5hCapPct != null);
  const [perUser, setPerUser] = useState(saved.perUser5hCapPct ?? DEFAULT_PER_USER_PCT);

  const save = useMutation({
    mutationFn: (body: Update) =>
      unwrap(client.PATCH("/api/pool/accounts/{accountId}", { params: { path: { accountId: account.id } }, body })),
    // An owner's own accounts carry their pool standing too ("My accounts").
    onSettled: () =>
      Promise.all([poolQuery, myAccountsQuery].map((query) => queryClient.invalidateQueries({ queryKey: query.queryKey }))),
  });

  const caps: Update = {};
  if (h5 !== saved.shared5hCapPct) caps.shared5hCapPct = h5;
  if (weekly !== saved.sharedWeeklyCapPct) caps.sharedWeeklyCapPct = weekly;
  if (perUserOn && perUser !== saved.perUser5hCapPct) caps.perUser5hCapPct = perUser;
  if (!perUserOn && saved.perUser5hCapPct != null) caps.clearPerUserCap = true;
  const changed = Object.keys(caps).length > 0;

  const owners = (users.data ?? [])
    .filter((user) => user.kind === "human" && (user.status === "active" || user.id === account.ownerUserId))
    .map((user) => ({ value: user.id, label: user.email != null ? `${user.displayName} (${user.email})` : user.displayName }));

  return (
    <div className={styles.control}>
      <Slider label={t("pool.caps.shared5h")} value={h5} disabled={save.isPending} onChange={setH5} />
      <Slider label={t("pool.caps.sharedWeekly")} value={weekly} disabled={save.isPending} onChange={setWeekly} />
      <p className={styles.hint}>{fill(t("pool.caps.hint"), { h5, weekly })}</p>
      <Toggle
        label={t("pool.caps.perUserToggle")}
        checked={perUserOn}
        disabled={save.isPending}
        onChange={setPerUserOn}
      />
      {perUserOn && (
        <Slider label={t("pool.caps.perUser")} value={perUser} disabled={save.isPending} onChange={setPerUser} />
      )}
      <div className={styles.row}>
        <Toggle
          label={t("pool.fallback.label")}
          checked={account.isFallback}
          disabled={save.isPending}
          onChange={(isFallback) => save.mutate({ isFallback })}
        />
        <Button variant="primary" disabled={!changed} busy={save.isPending} onClick={() => save.mutate(caps)}>
          {t("pool.caps.save")}
        </Button>
      </div>
      {isAdmin && owners.length > 0 && (
        <Select
          label={t("pool.owner.label")}
          value={account.ownerUserId ?? ""}
          disabled={save.isPending}
          options={[
            ...(account.ownerUserId == null ? [{ value: "", label: t("pool.owner.none"), disabled: true }] : []),
            ...owners,
          ]}
          onChange={(event) => save.mutate({ ownerUserId: event.target.value })}
        />
      )}
      {save.isError && <p role="alert">{errorMessage(save.error)}</p>}
    </div>
  );
}
