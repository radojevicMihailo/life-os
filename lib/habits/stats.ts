import { addDays, parseISO } from "date-fns";
import type { Habit, HabitLog } from "@/db/schema/habits";
import { isoDate, weekKey } from "./date";
import { isInRange, isScheduledOn } from "./schedule";
import { inactiveOn, trackingEnd } from "./status";

export function statisticsEnd(habit: Habit, today: Date): Date {
  const end = trackingEnd(habit);
  return end && end < isoDate(today) ? parseISO(end) : today;
}

export type LogMap = Map<string, number>;

export function buildLogMap(logs: HabitLog[]): LogMap {
  const m = new Map<string, number>();
  for (const l of logs) m.set(l.date, l.count);
  return m;
}

export function metOnDay(habit: Habit, count: number | undefined): boolean {
  if (count == null) return false;
  if (habit.kind === "binary") return count >= 1;
  return count >= habit.targetCount;
}

export function dayProgress(habit: Habit, count: number | undefined): number {
  if (count == null || count <= 0) return 0;
  if (habit.kind === "binary") return 1;
  return Math.min(1, count / Math.max(1, habit.targetCount));
}

function currentStreakDailyLike(
  habit: Habit,
  logs: LogMap,
  today: Date,
): number {
  let streak = 0;
  let cursor = statisticsEnd(habit, today);
  while (true) {
    const iso = isoDate(cursor);
    if (!isInRange(habit, iso)) break;
    const met = metOnDay(habit, logs.get(iso));
    if (isScheduledOn(habit, cursor, iso, met)) {
      if (met) streak++;
      else if (iso === isoDate(today) && !logs.has(iso)) {
        // today not yet logged — skip without breaking
      } else break;
    }
    cursor = addDays(cursor, -1);
    if (streak > 3650) break;
  }
  return streak;
}

function weekResult(
  habit: Habit,
  logs: LogMap,
  weekStart: Date,
  through: Date,
): "met" | "paused" | "missed" {
  let met = 0;
  let available = 0;
  let paused = false;
  for (let i = 0; i < 7; i++) {
    const d = addDays(weekStart, i);
    const iso = isoDate(d);
    if (!isInRange(habit, iso)) continue;
    const done = metOnDay(habit, logs.get(iso));
    if (inactiveOn(habit, iso) && !done) {
      paused = true;
      continue;
    }
    if (iso > isoDate(through)) continue;
    available++;
    if (done) met++;
  }
  if (met >= habit.weeklyTarget) return "met";
  return paused && available < habit.weeklyTarget ? "paused" : "missed";
}

function currentStreakWeekly(habit: Habit, logs: LogMap, today: Date): number {
  let streak = 0;
  let cursor = statisticsEnd(habit, today);
  const through = statisticsEnd(habit, today);
  const isCurrentWeek = (d: Date) => isoDate(through) === isoDate(today) && weekKey(d) === weekKey(today);
  while (true) {
    const ws = parseISO(weekKey(cursor));
    const result = weekResult(habit, logs, ws, through);
    if (result === "met") streak++;
    else if (result === "missed" && !isCurrentWeek(cursor)) break;
    cursor = addDays(ws, -1);
    if (streak > 520) break;
  }
  return streak;
}

export function currentStreak(habit: Habit, logs: LogMap, today: Date): number {
  if (isoDate(statisticsEnd(habit, today)) < habit.startDate) return 0;
  if (habit.cadence === "weekly_target") return currentStreakWeekly(habit, logs, today);
  return currentStreakDailyLike(habit, logs, today);
}

export function bestStreak(habit: Habit, logs: LogMap, today: Date): number {
  const start = parseISO(habit.startDate);
  const through = statisticsEnd(habit, today);
  if (habit.cadence === "weekly_target") {
    let best = 0;
    let run = 0;
    let ws = parseISO(weekKey(start));
    const end = through;
    while (ws <= end) {
      const result = weekResult(habit, logs, ws, through);
      if (result === "met") {
        run++;
        if (run > best) best = run;
      } else if (result === "missed") {
        run = 0;
      }
      ws = addDays(ws, 7);
    }
    return best;
  }

  let best = 0;
  let run = 0;
  let cursor = start;
  while (cursor <= through) {
    const iso = isoDate(cursor);
    const met = metOnDay(habit, logs.get(iso));
    if (isScheduledOn(habit, cursor, iso, met)) {
      if (met) {
        run++;
        if (run > best) best = run;
      } else {
        run = 0;
      }
    }
    cursor = addDays(cursor, 1);
  }
  return best;
}

export function completionPct30d(
  habit: Habit,
  logs: LogMap,
  today: Date,
): number {
  const through = statisticsEnd(habit, today);
  let scheduled = 0;
  let met = 0;
  for (let i = 0; i < 30; i++) {
    const d = addDays(through, -i);
    const iso = isoDate(d);
    const done = metOnDay(habit, logs.get(iso));
    if (!isScheduledOn(habit, d, iso, done)) continue;
    scheduled++;
    if (done) met++;
  }
  if (scheduled === 0) return 0;
  return Math.round((met / scheduled) * 100);
}
