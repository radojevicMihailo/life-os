import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { Routine, RoutineRun } from "@/db/schema/routines";
import { commandSchema, entryRef, normalizePeriod, pendingSteps, planSchema, routineDay, stepMinutes, type RoutinePlan } from "./model";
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
  it("rejects ambiguous steps, missing links, invalid dates, schedules and time", () => {
    expect(normalizePeriod("  pOsLe   TRENINGA  ")).toBe("Posle treninga");
    for (const patch of [
      { steps: [] }, { days: 0 }, { time: "25:00" }, { time: "", remind: true },
      { steps: [plan.steps[0], plan.steps[0]] }, { steps: [{ ...plan.steps[0], kind: "task" }] },
      ...[0, -1, 1.5, 1441].map(minutes => ({ steps: [{ ...plan.steps[0], minutes }] })),
    ]) expect(planSchema.safeParse({ ...plan, ...patch }).success).toBe(false);
    expect(commandSchema.safeParse({ ...target, action: "today", day: "2026-02-30", steps: plan.steps }).success).toBe(false);
  });
  it("keeps completed steps intact and moves pending ones without rewriting the template", () => {
    const [water, breakfast, walk] = plan.steps;
    const first = updateProgress(run, { ...target, action: "done", stepId: water.id }, now);
    const later = updateProgress(first, { ...target, action: "later", stepId: breakfast.id }, now);
    expect(pendingSteps(later)).toEqual([walk, breakfast]);
    expect(pendingSteps(run)).toEqual([water, breakfast, walk]);
    expect(() => updateProgress(later, { ...target, action: "today", steps: [breakfast] }, now)).toThrow();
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
