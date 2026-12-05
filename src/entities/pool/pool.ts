import { queryOptions } from "@tanstack/react-query";
import { client, unwrap } from "../../shared/api/client";
import type { components } from "../../shared/api/schema";

export type PoolOverview = components["schemas"]["PoolOverview"];
export type PoolAccount = components["schemas"]["PoolAccount"];
export type PoolWindow = components["schemas"]["PoolWindow"];
export type PoolCaps = components["schemas"]["PoolCaps"];
export type PoolStatus = components["schemas"]["PoolStatus"];

/** What other users may take of a newly added account, as the backend sets it. */
export const DEFAULT_CAPS: PoolCaps = { shared5hCapPct: 75, sharedWeeklyCapPct: 25, perUser5hCapPct: null };

/** The per-user cap a user starts from when they switch it on. */
export const DEFAULT_PER_USER_PCT = 25;

/**
 * The shared pool's health. Refreshed every minute: use moves with every
 * request, and the dashboard is watched rather than read once.
 */
export const poolQuery = queryOptions({
  queryKey: ["pool"],
  queryFn: ({ signal }) => unwrap(client.GET("/api/pool/quota", { signal })),
  refetchInterval: 60_000,
});
