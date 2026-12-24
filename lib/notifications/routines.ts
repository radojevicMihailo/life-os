import type { Pool } from "pg";
import { routineGuideHref } from "../routines/links";
import type { Reminder } from "./types";

// Only a time chosen in the editor can produce a reminder. Include tomorrow
// when the reminder window crosses midnight in Belgrade.
export async function collectRoutineReminders(database: Pick<Pool, "query">, now: Date): Promise<Reminder[]> {
  const horizon = new Date(now.getTime() + 10 * 60_000);
  const { rows } = await database.query<{ id: string; title: string; starts_at: Date }>(`
    WITH dates AS (
      SELECT ($1::timestamptz AT TIME ZONE 'Europe/Belgrade')::date AS day
      UNION SELECT ($2::timestamptz AT TIME ZONE 'Europe/Belgrade')::date
    ), choices AS (
      SELECT d.day, t.id, coalesce(saved.plan, t.plan) AS plan
      FROM dates d CROSS JOIN routines t
      LEFT JOIN routine_runs saved ON saved.day=d.day AND saved.period=t.period AND saved.routine_id=t.id
      WHERE t.active AND saved.started_at IS NULL AND (t.plan->>'days')::integer & (1 << (extract(isodow FROM d.day)::integer - 1)) <> 0
        AND NOT EXISTS (
          SELECT FROM routine_runs r WHERE r.day=d.day AND r.period=t.period AND r.selected
        )
      UNION ALL
      SELECT r.day, r.routine_id, r.plan FROM routine_runs r JOIN dates d ON d.day=r.day
      WHERE r.selected AND r.started_at IS NULL
    ), timed AS (
      SELECT id, plan->>'title' AS title,
        (day + nullif(plan->>'time','')::time) AT TIME ZONE 'Europe/Belgrade' AS starts_at
      FROM choices WHERE (plan->>'remind')::boolean
    )
    SELECT * FROM timed WHERE starts_at > $1 AND starts_at <= $2
  `, [now, horizon]);
  return rows.map(row => ({
    key: "routine:" + row.id, type: "routine", startsAt: row.starts_at, title: row.title, url: routineGuideHref(row.id),
  }));
}
