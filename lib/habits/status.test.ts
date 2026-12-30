import { describe, expect, it } from "vitest";
import type { Habit } from "@/db/schema/habits";
import { habitStatus, statusChange, canLogHabit } from "./status";
import { bestStreak, completionPct30d, currentStreak } from "./stats";

const base: Habit = {
  id: "reading", title: "Čitanje", description: null, unit: null, sortOrder: 0,
  createdAt: new Date(), updatedAt: new Date(), targetCount: 1, weekdays: 127, weeklyTarget: 0,
  kind: "binary", cadence: "daily", status: "active", startDate: "2026-12-01",
  endDate: null, inactiveSince: null, breaks: [], archivedAt: null,
};
const first = "2026-12-01";
const second = "2026-12-02";
const third = "2026-12-03";
const fourth = "2026-12-04";

describe("habit status", () => {
  it("allows collecting paused habits in advance without counting the time before activation", () => {
    const paused = { ...base, ...statusChange(base, "paused", first) };
    expect(habitStatus(paused, second)).toBe("paused");
    expect(canLogHabit(paused, second)).toBe(false);
    const active = { ...paused, ...statusChange(paused, "active", fourth) };
    expect(canLogHabit(active, second)).toBe(false);
    expect(canLogHabit(active, fourth)).toBe(true);
    expect(completionPct30d(active, new Map([[fourth, 1]]), new Date(2026, 11, 4))).toBe(100);
  });
  it("keeps a logged day and skips the pause when resuming or finishing", () => {
    const logs = new Map([[first, 1], [second, 1]]);
    const paused = { ...base, ...statusChange(base, "paused", second) };
    const done = { ...paused, ...statusChange(paused, "completed", third) };
    expect(habitStatus(done, third)).toBe("completed");
    expect(canLogHabit(done, third)).toBe(false);
    expect(currentStreak(done, logs, new Date(2027, 2, 1))).toBe(2);
    expect(completionPct30d(done, logs, new Date(2027, 2, 1))).toBe(100);
    const resumed = { ...done, ...statusChange(done, "active", fourth) };
    logs.set(fourth, 1);
    const today = new Date(2026, 11, 4);
    expect(currentStreak(resumed, logs, today)).toBe(3);
    expect(bestStreak(resumed, logs, today)).toBe(3);
    expect(completionPct30d(resumed, logs, today)).toBe(100);
  });
  it("handles same-day changes, scheduled starts and expired dates", () => {
    const scheduled = { ...base, startDate: fourth };
    expect(habitStatus(scheduled, first)).toBe("scheduled");
    expect(habitStatus(scheduled, fourth)).toBe("active");
    expect(statusChange(scheduled, "active", first).startDate).toBe(first);
    const expired = { ...base, endDate: first };
    expect(habitStatus(expired, first)).toBe("active");
    expect(habitStatus(expired, second)).toBe("completed");
    const active = { ...expired, ...statusChange(expired, "active", fourth) };
    expect(active.endDate).toBeNull();
    expect(canLogHabit(active, second)).toBe(false);
    const paused = { ...active, ...statusChange(active, "paused", fourth) };
    expect(statusChange(paused, "active", fourth).breaks).toEqual(active.breaks);
    expect(canLogHabit({ ...active, archivedAt: new Date() }, fourth)).toBe(false);
  });
  it("skips fully paused weeks and preserves weekly streaks", () => {
    const weekly = { ...base, cadence: "weekly_target" as const, weeklyTarget: 2 };
    const paused = { ...weekly, ...statusChange(weekly, "paused", "2026-12-07") };
    const resumed = { ...paused, ...statusChange(paused, "active", "2026-12-21") };
    const logs = new Map([[first, 1], [second, 1], ["2026-12-21", 1], ["2026-12-22", 1]]);
    expect(currentStreak(resumed, logs, new Date(2026, 11, 22))).toBe(2);
    expect(bestStreak(resumed, logs, new Date(2026, 11, 22))).toBe(2);
  });
  it("does not count an interrupted daily goal as a miss while on pause", () => {
    const counted = { ...base, kind: "count" as const, targetCount: 10 };
    const paused = { ...counted, ...statusChange(counted, "paused", second) };
    const logs = new Map([[first, 10], [second, 3]]);
    expect(currentStreak(paused, logs, new Date(2026, 11, 9))).toBe(1);
    expect(completionPct30d(paused, logs, new Date(2026, 11, 9))).toBe(100);
    const resumed = { ...paused, ...statusChange(paused, "active", second) };
    expect(completionPct30d(resumed, logs, new Date(2026, 11, 2))).toBe(50);
  });
});
