import { defaultLimits } from "@runoza/contracts";
import { sql } from "@runoza/db";

// Transport allowance for the final answer only. Tool admission uses zero.
export const FINAL_RESPONSE_GRACE_MS = 180000;

/** Durable active-work budget. Union overlapping approval intervals so parallel
 * approvals cannot multiply the time credited back to a run. Pending approvals
 * stop the clock; completed decisions survive worker recovery. */
export function remainingRunTime(alias: string) {
  const column = (name: string) => sql.ref(`${alias}.${name}`);
  const started = column("generation_started_at");
  return sql<number | null>`CASE
    WHEN ${column("mode")} <> 'code' OR ${column("compaction_only")} THEN NULL
    ELSE 60000::bigint * COALESCE((${column("coding_config")} #>> '{limits,codeMinutes}')::int,${defaultLimits.codeMinutes}) - COALESCE(extract(epoch FROM (now()-${started}))*1000,0)
      + COALESCE((SELECT sum(extract(epoch FROM (upper(w)-lower(w)))*1000)
        FROM unnest((SELECT range_agg(tstzrange(
          greatest(a.created_at,${started}),least(COALESCE(a.decided_at,now()),now()),'[)'))
          FROM code_actions a WHERE a.run_id=${column("id")}
            AND ${started} IS NOT NULL
            AND (a.status='pending' OR a.decided_at IS NOT NULL)
            AND greatest(a.created_at,${started}) <= least(COALESCE(a.decided_at,now()),now())
        )) AS waits(w)),0)
    END`;
}
