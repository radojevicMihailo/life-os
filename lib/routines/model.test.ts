import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { Routine, RoutineRun } from "@/db/schema/routines";
import { blankStep, commandSchema, entryRef, linkHabit, normalizePeriod, pendingSteps, planSchema, routineDay, stepActionKey, stepMinutes, stepTimes, type RoutinePlan } from "./model";
import { updateProgress } from "./progress";

const now = new Date("2026-12-20T07:25:00Z");
const plan: RoutinePlan = {
  title: "Jutarnja", time: "08:00", remind: false, days: 127, icon: "sun", color: "gold",
  steps: ["Voda", "Doručak", "Šetnja"].map((title, i) => ({
    title, id: randomUUID(), kind: "plain", minutes: 10, optional: i === 2, ref: null,
  })),
};
const morning: Routine = { id: randomUUID(), period: "Jutro", active: true, archived: false, createdAt: now, revision: 1, plan };
const short = { ...morning, id: randomUUID(), active: false, plan: { ...plan, title: "Kratka" } };
const night = { ...morning, period: "Veče", id: randomUUID(), plan: { ...plan, title: "Večernja", time: "22:00" } };
const run: RoutineRun = {
  id: randomUUID(), day: "2026-12-20", period: "Jutro", routineId: short.id, plan: short.plan,
  startedAt: now, updatedAt: now, selected: true, revision: 1, results: [], custom: true,
};
const target = entryRef(routineDay(now, [morning, short], [run]).entries[0]);

describe("rutine", () => {
  it("links a habit without overwriting a custom step name, duration or optional flag", () => {
    const water = { id: randomUUID(), name: "Voda", kind: "count" as const, targetCount: 8, unit: "čaše" };
    const book = { id: randomUUID(), name: "Čitanje", kind: "binary" as const, targetCount: 1, unit: null };
    const linked = linkHabit(blankStep(randomUUID()), water);
    expect(linked).toMatchObject({ title: "Voda", kind: "habit", ref: water.id, habitMode: "target" });
    expect(linkHabit(linked, book, water)).toMatchObject({ title: "Čitanje", ref: book.id, habitMode: undefined });
    const custom = { ...linked, title: "Posle kafe", minutes: 5, optional: true };
    expect(linkHabit(custom, book, water)).toMatchObject({ title: custom.title, minutes: 5, optional: true, ref: book.id });
  });
  it("keeps a single logging identity for a habit step and accepts old plans without a mode", () => {
    const legacy = { ...plan.steps[0], kind: "habit" as const, ref: randomUUID() };
    const linked = { ...legacy, habitMode: "target" as const };
    const parsed = planSchema.parse({ ...plan, steps: [linked] });
    expect(parsed.steps).toEqual([linked]);
    expect(planSchema.parse({ ...plan, steps: [legacy] }).steps).toEqual([legacy]);
    expect(stepActionKey(linked)).toBe(stepActionKey(legacy));
    expect(planSchema.safeParse({ ...plan, steps: [{ ...linked, kind: "task" }] }).success).toBe(false);
    expect(planSchema.safeParse({ ...plan, steps: [{ ...linked, habitMode: "other" }] }).success).toBe(false);
  });
  it("keeps today's choice separate from an active routine and the other periods until Belgrade midnight", () => {
    const list = [morning, short, night];
    const selected = (date: string) => routineDay(new Date(date), list, [run]).entries.map(e => e.id);
    expect(selected("2026-12-20T22:59:59Z")).toEqual([short.id, night.id]);
    expect(selected("2026-12-20T23:00:00Z")).toEqual([morning.id, night.id]);
    expect(routineDay(now, list, [{ ...run, selected: false }]).entries[0].id).toBe(morning.id);
  });
  it("respects the local weekday even on a DST weekend and allows an explicit exception", () => {
    const monday = { ...morning, plan: { ...plan, days: 1 } };
    expect(routineDay(new Date("2026-03-29T22:00:00Z"), [monday], []).entries).toHaveLength(1);
    expect(routineDay(now, [monday], []).entries).toHaveLength(0);
    expect(routineDay(now, [monday], [{ ...run, routineId: monday.id }]).entries).toHaveLength(1);
  });
  it("suggests the routine for the time of day while keeping an unfinished run first", () => {
    const late = new Date("2026-12-20T21:15:00Z");
    expect(routineDay(late, [morning, night], []).suggested).toBe("Veče");
    expect(routineDay(late, [morning, short, night], [run]).suggested).toBe("Jutro");
  });
  it("keeps the actual start separate from the plan on start, reload and shortening", () => {
    const state = { ...run, startedAt: null };
    const start = { ...target, action: "start" as const };
    expect(updateProgress(state, start, now).startedAt).toBe(now);
    const command = commandSchema.parse({ ...start, startTime: "07:45" });
    if (command.action !== "start") throw new Error("Expected start");
    const started = updateProgress(state, command, now);
    const [entry] = routineDay(now, [short], [{ ...run, ...started }]).entries;
    expect(entry.startedAt).toEqual(new Date("2026-12-20T06:45:00Z"));
    expect(entry.plan.time).toBe("08:00");
    expect(updateProgress(started, { ...target, action: "shorten" }, now).startedAt).toEqual(entry.startedAt);
    expect(() => updateProgress(started, start, now)).toThrow();
  });
  it("can start with required steps only at a given local time in summer", () => {
    const summer = new Date("2026-07-01T07:00:00Z");
    const shortened = updateProgress({ ...run, startedAt: null },
      { ...target, day: "2026-07-01", action: "shorten", startTime: "00:15" }, summer);
    expect(shortened.startedAt).toEqual(new Date("2026-06-30T22:15:00Z"));
    expect(shortened.results[0].at).toBe(summer.toISOString());
  });
  it("rejects invalid, future and nonexistent local start times", () => {
    const start = { ...target, action: "start" as const };
    const state = { ...run, startedAt: null };
    for (const startTime of ["24:00", "03:60", "8:00", "08:00:00"]) {
      expect(commandSchema.safeParse({ ...start, startTime }).success).toBe(false);
    }
    expect(() => updateProgress(state, { ...start, startTime: "08:26" }, now)).toThrow(/budućnosti/);
    expect(() => updateProgress(state, { ...start, day: "2026-03-29", startTime: "02:10" },
      new Date("2026-03-29T07:00:00Z"))).toThrow(/ne postoji/);
  });
  it("uses the latest past occurrence of a repeated Belgrade clock time", () => {
    const start = { ...target, action: "start" as const, day: "2026-10-25", startTime: "02:30" };
    const state = { ...run, startedAt: null };
    expect(updateProgress(state, start, new Date("2026-10-25T01:15:00Z")).startedAt).toEqual(new Date("2026-10-25T00:30:00Z"));
    expect(updateProgress(state, start, new Date("2026-10-25T01:45:00Z")).startedAt).toEqual(new Date("2026-10-25T01:30:00Z"));
  });
  it("accumulates only entered durations and wraps the planned schedule at midnight", () => {
    const [water, breakfast, walk] = plan.steps;
    const steps = [water, { ...breakfast, minutes: null }, walk];
    expect([...stepTimes(steps, "23:55")]).toEqual([
      [water.id, "23:55–00:05"], [breakfast.id, "00:05"], [walk.id, "00:05–00:15"],
    ]);
    expect(stepTimes(steps, "").size).toBe(0);
    expect(stepTimes([{ ...water, minutes: null }], now).size).toBe(0);
  });
  it("ignores invalid durations in the live preview while editing", () => {
    const steps = [{ ...plan.steps[0], minutes: -5 }, plan.steps[1]];
    expect(stepMinutes(steps)).toBe(10);
    expect([...stepTimes(steps, "07:00").values()]).toEqual(["07:00", "07:00–07:10"]);
  });
  it("anchors estimates to the actual start, counting done steps but excluding skipped ones", () => {
    const [water, breakfast, walk] = plan.steps;
    const done = updateProgress(run, { ...target, action: "done", stepId: water.id }, now);
    const skipped = updateProgress(done, { ...target, action: "skip", stepId: breakfast.id }, now);
    expect([...stepTimes(plan.steps, now, skipped.results)]).toEqual([
      [water.id, "08:25–08:35"], [walk.id, "08:35–08:45"],
    ]);
    expect(stepTimes(plan.steps, new Date("2026-03-29T00:55:00Z")).get(water.id)).toBe("01:55–03:05");
  });
  it("keeps existing plans and counts only specified durations, independently of optional steps", () => {
    expect(planSchema.parse(plan)).toEqual(plan);
    const untimed = planSchema.parse({
      ...plan, purpose: "  Mirno jutro.\nBez telefona.  ",
      steps: [{ ...plan.steps[0], minutes: null }, { ...plan.steps[2], minutes: undefined }],
    });
    expect(untimed.purpose).toBe("Mirno jutro.\nBez telefona.");
    expect(untimed.steps.map(s => s.minutes)).toEqual([null, null]);
    expect(untimed.steps[0].optional).toBe(false);
    expect(stepMinutes(untimed.steps)).toBe(0);
    expect(stepMinutes([...untimed.steps, plan.steps[1]])).toBe(10);
  });
  it("keeps, edits and clears today's purpose without changing the saved routine", () => {
    const state = { ...run, plan: { ...run.plan, purpose: "Uspori" } };
    const today = { ...target, action: "today" as const, steps: plan.steps };
    expect(updateProgress(state, today, now).plan.purpose).toBe("Uspori");
    const changed = updateProgress(state, { ...today, purpose: "Diši" }, now);
    expect(changed.plan.purpose).toBe("Diši");
    expect(updateProgress(changed, { ...today, purpose: "" }, now).plan.purpose).toBe("");
    expect(state.plan.purpose).toBe("Uspori");
  });
  it("allows a different schedule just for today until the routine starts", () => {
    const today = { ...target, action: "today" as const, steps: plan.steps };
    const schedule = { time: "09:15", remind: true };
    const state = { ...run, startedAt: null };
    const changed = updateProgress(state, { ...today, schedule }, now);
    expect(changed.plan).toMatchObject(schedule);
    expect(changed.startedAt).toBeNull();
    expect(state.plan.time).toBe("08:00");
    expect(updateProgress(changed, today, now).plan).toMatchObject(schedule);
    expect(commandSchema.safeParse({ ...today, schedule: { time: "", remind: true } }).success).toBe(false);
    expect(() => updateProgress(run, { ...today, schedule }, now)).toThrow();
  });
  it("rejects ambiguous steps, missing links, invalid dates, schedules and time", () => {
    expect(normalizePeriod("  pOsLe   TRENINGA  ")).toBe("Posle treninga");
    for (const patch of [
      { steps: [] }, { days: 0 }, { time: "25:00" }, { time: "", remind: true },
      { steps: [plan.steps[0], plan.steps[0]] }, { steps: [{ ...plan.steps[0], kind: "task" }] },
      ...[0, -1, 1.5, 1441].map(minutes => ({ steps: [{ ...plan.steps[0], minutes }] })),
    ]) expect(planSchema.safeParse({ ...plan, ...patch }).success).toBe(false);
    expect(commandSchema.safeParse({ ...target, action: "today", day: "2026-02-30", steps: plan.steps }).success).toBe(false);
  });
  it("can undo any resolved step after completion without losing other results or the start time", () => {
    const [water, breakfast, walk] = plan.steps;
    const done = updateProgress(run, { ...target, action: "done", stepId: water.id }, now);
    const skipped = updateProgress(done, { ...target, action: "skip", stepId: breakfast.id }, now);
    const finished = updateProgress(skipped, { ...target, action: "done", stepId: walk.id }, now);
    const restored = updateProgress(finished, { ...target, action: "undo", stepId: water.id }, now);
    expect(restored.startedAt).toBe(now);
    expect(restored.results).toEqual(finished.results.slice(1));
    expect(pendingSteps(restored)).toEqual([water]);
    expect(() => updateProgress(restored, { ...target, action: "undo", stepId: water.id }, now)).toThrow();
    const both = updateProgress(restored, { ...target, action: "undo", stepId: breakfast.id }, now);
    expect(pendingSteps(both)).toEqual([water, breakfast]);
    expect(finished.results).toHaveLength(3);
  });
  it("restarts a completed routine with today's edits and allows a fresh actual start", () => {
    const state = { ...run, results: plan.steps.map(s => ({
      id: s.id, status: s.optional ? "skipped" as const : "done" as const, at: now.toISOString(),
    })) };
    const reset = updateProgress(state, { ...target, action: "restart" }, now);
    expect(reset).toEqual({ plan: short.plan, results: [], startedAt: null, custom: true });
    expect(pendingSteps(reset)).toEqual(short.plan.steps);
    expect(() => updateProgress(reset, { ...target, action: "restart" }, now)).toThrow();
    expect(() => updateProgress(reset, { ...target, action: "done", stepId: plan.steps[0].id }, now)).toThrow();
    expect(updateProgress(reset, { ...target, action: "start", startTime: "08:10" }, now).startedAt)
      .toEqual(new Date("2026-12-20T07:10:00Z"));
  });
  it("allows edits and removal of completed steps while keeping results tied to the same action", () => {
    const [water, breakfast, walk] = plan.steps;
    const state = { ...run, results: plan.steps.map(s => ({ id: s.id, status: "done" as const, at: now.toISOString() })) };
    const changed = updateProgress(state, { ...target, action: "today", steps: [
      { ...walk, title: "Duži krug", minutes: 20 }, { ...water, kind: "habit", ref: randomUUID() },
    ] }, now);
    expect(changed.plan.steps.map(s => s.title)).toEqual(["Duži krug", water.title]);
    expect(changed.results).toEqual([state.results[2]]);
    expect(pendingSteps(changed).map(s => s.id)).toEqual([water.id]);
    expect(state.plan.steps[1]).toEqual(breakfast);
    expect(state.results).toHaveLength(3);
  });
  it("can correct today's name and actual start without changing the plan or starting an idle routine", () => {
    const today = { ...target, action: "today" as const, steps: plan.steps, title: "Kasno jutro", startTime: "08:05" };
    const corrected = updateProgress(run, today, now);
    expect(corrected.startedAt).toEqual(new Date("2026-12-20T07:05:00Z"));
    expect(corrected.plan.title).toBe("Kasno jutro");
    expect(corrected.plan.time).toBe("08:00");
    expect(run.plan.title).toBe("Kratka");
    expect(() => updateProgress({ ...run, startedAt: null }, today, now)).toThrow();
    expect(() => updateProgress(run, { ...today, startTime: "09:00" }, now)).toThrow();
    expect(commandSchema.safeParse({ ...today, startTime: "" }).success).toBe(false);
  });
  it("moves pending steps and keeps results for completed steps left in the daily plan", () => {
    const [water, breakfast, walk] = plan.steps;
    const first = updateProgress(run, { ...target, action: "done", stepId: water.id }, now);
    const later = updateProgress(first, { ...target, action: "later", stepId: breakfast.id }, now);
    expect(pendingSteps(later)).toEqual([walk, breakfast]);
    expect(pendingSteps(run)).toEqual([water, breakfast, walk]);
    expect(updateProgress(later, { ...target, action: "today", steps: [breakfast] }, now).results).toEqual([]);
    expect(() => updateProgress(later, { ...target, action: "done", stepId: water.id }, now)).toThrow();
    const changed = updateProgress(later, { ...target, action: "today", steps: [water, { ...walk, minutes: 5 }] }, now);
    expect(changed.results).toEqual(first.results);
    expect(pendingSteps(changed)[0].minutes).toBe(5);
  });
  it("shortens only the current day and records skipped steps separately", () => {
    const shorter = updateProgress({ ...run, startedAt: null }, { ...target, action: "shorten" }, now);
    expect(shorter.startedAt).toBe(now);
    expect(shorter.results.map(r => r.status)).toEqual(["skipped"]);
    expect(pendingSteps(shorter)).toEqual(plan.steps.slice(0, 2));
    expect(run.results).toEqual([]);
  });
});
