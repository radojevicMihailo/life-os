import { z } from "zod";
import type { Habit } from "@/db/schema/habits";
import type { Routine, RoutineRun } from "@/db/schema/routines";
import { belgradeCalendarDate, belgradeClock, belgradeDayKey } from "@/lib/day";
import { weekdayBit } from "@/lib/habits/schedule";

export const periodSuggestions = ["Jutro", "Prepodne", "Posao", "Popodne", "Trening", "Veče"];
export const purposeMaxLength = 5000;
export const maxStepMinutes = 1440;
export const icons = ["sunrise", "sun", "coffee", "work", "activity", "book", "moon", "heart"] as const;
export const colors = ["clay", "green", "gold", "violet", "blue"] as const;
export const linkLabels = {
  plain: "Običan korak", habit: "Navika", task: "Zadatak", workout: "Plan treninga",
  meal: "Šablon obroka", focus: "Pomodoro",
};
export type HabitOption = Pick<Habit, "id" | "kind" | "targetCount" | "unit"> & { name: string };
export type Catalog = Record<"task" | "workout" | "meal", { id: string; name: string }[]> & { habit: HabitOption[] };

export function normalizePeriod(value: string) {
  const cleaned = value.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("sr-Latn");
  return cleaned.charAt(0).toLocaleUpperCase("sr-Latn") + cleaned.slice(1);
}

const period = z.string().transform(normalizePeriod).pipe(z.string().min(1, "Unesi deo dana.").max(60));
const schedule = z.object({
  time: z.string().regex(/^$|^([01]\d|2[0-3]):[0-5]\d$/, "Vreme nije ispravno."),
  remind: z.boolean(),
}).refine(p => !p.remind || p.time, "Za podsetnik unesi vreme početka.");

const step = z.object({
  id: z.uuid(),
  title: z.string().trim().min(1, "Unesi naziv svakog koraka.").max(200),
  minutes: z.number().int().min(1, "Unesi bar jedan minut ili ostavi trajanje prazno.").max(maxStepMinutes).nullable().default(null),
  optional: z.boolean(),
  kind: z.enum(["plain", "habit", "task", "workout", "meal", "focus"]),
  ref: z.uuid().nullable(),
  // Existing counted steps without a mode keep adding one repetition.
  habitMode: z.enum(["target", "increment"]).optional(),
}).refine(s => (s.kind === "plain" || s.kind === "focus") === (s.ref === null), "Izaberi šta povezuješ sa korakom.")
  .refine(s => !s.habitMode || s.kind === "habit", "Način upisa važi samo za navike.");

export const planSchema = schedule.safeExtend({
  title: z.string().trim().min(1, "Unesi naziv rutine.").max(100),
  purpose: z.string().trim().max(purposeMaxLength, `Svrha rutine može imati do ${purposeMaxLength} znakova.`).optional(),
  icon: z.enum(icons),
  color: z.enum(colors),
  days: z.number().int().min(1, "Izaberi bar jedan dan.").max(127),
  steps: z.array(step).min(1, "Dodaj bar jedan korak.").max(200)
    .refine(steps => new Set(steps.map(s => s.id)).size === steps.length, "Koraci moraju imati različite oznake."),
});

export type RoutinePlan = z.infer<typeof planSchema>;
// Only the saved daily snapshot can remember side effects from an earlier pass.
export type RoutineRunPlan = RoutinePlan & { recordedLinks?: string[] };
export type Step = RoutinePlan["steps"][number];
export type StepResult = { id: string; status: "done" | "skipped"; at: string };
export type DayEntry = {
  id: string; period: string; day: string; plan: RoutineRunPlan;
  revision: number; runRevision: number; startedAt: Date | null; custom: boolean; results: StepResult[];
};
export type RoutineDay = {
  day: string; entries: DayEntry[]; suggested: string | undefined;
  choices: { id: string; period: string; revision: number; active: boolean; title: string }[];
};

const version = z.number().int().positive();
const ref = z.object({ id: z.uuid(), revision: version });
const current = ref.extend({ period, day: z.iso.date(), runRevision: z.number().int().nonnegative() });
export const commandSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), target: ref.nullable(), period, plan: planSchema, active: z.boolean() }),
  ref.extend({ action: z.enum(["activate", "deactivate", "archive", "restore"]) }),
  ref.extend({ action: z.literal("choose"), day: z.iso.date() }),
  current.extend({
    action: z.literal("today"), steps: planSchema.shape.steps, purpose: planSchema.shape.purpose,
    title: planSchema.shape.title.optional(), schedule: schedule.optional(),
    startTime: schedule.shape.time.min(1, "Unesi vreme početka.").optional(),
  }),
  current.extend({ action: z.enum(["start", "shorten"]), startTime: schedule.shape.time.optional() }),
  current.extend({ action: z.literal("restart") }),
  current.extend({ action: z.enum(["done", "skip", "later", "undo"]), stepId: z.uuid() }),
]);
export type RoutineCommand = z.infer<typeof commandSchema>;

export function blankStep(id: string): Step {
  return { id, title: "", minutes: null, optional: false, kind: "plain", ref: null };
}

export function linkHabit(step: Step, habit: HabitOption, previous?: HabitOption): Step {
  const useName = !step.title.trim() || step.title === previous?.name.slice(0, 200);
  return {
    ...step, kind: "habit", ref: habit.id,
    title: useName ? habit.name.slice(0, 200) : step.title,
    habitMode: habit.kind === "count" ? "target" : undefined,
  };
}

export function habitTargetLabel(habit: HabitOption) {
  return [habit.targetCount, habit.unit].filter(Boolean).join(" ");
}

function duration({ minutes }: Step) {
  return minutes && Number.isInteger(minutes) && minutes > 0 && minutes <= maxStepMinutes ? minutes : 0;
}

export function stepMinutes(steps: Step[]) {
  return steps.reduce((sum, step) => sum + duration(step), 0);
}

export function clockMinutes(time: string) {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}

export function stepTimes(steps: Step[], start: string | Date, results: StepResult[] = []) {
  const times = new Map<string, string>();
  if (!start) return times;
  const skipped = new Set(results.filter(r => r.status === "skipped").map(r => r.id));
  const scheduled = steps.filter(s => !skipped.has(s.id));
  if (!scheduled.some(duration)) return times;

  // A template has no date. For a run, elapsed minutes can cross a clock change.
  let cursor = typeof start === "string" ? clockMinutes(start) : 0;
  function clock() {
    if (start instanceof Date) return belgradeClock.format(start.getTime() + cursor * 60_000);
    const hour = Math.floor(cursor / 60) % 24;
    return String(hour).padStart(2, "0") + ":" + String(cursor % 60).padStart(2, "0");
  }
  let from = clock();
  for (const step of scheduled) {
    const minutes = duration(step);
    cursor += minutes;
    const to = minutes ? clock() : from;
    times.set(step.id, minutes ? from + "–" + to : from);
    from = to;
  }
  return times;
}

export function pendingSteps(entry: Pick<DayEntry, "results" | "plan">) {
  const resolved = new Set(entry.results.map(r => r.id));
  return entry.plan.steps.filter(s => !resolved.has(s.id));
}

export function stepActionKey({ id, kind, ref }: Step) {
  return `${id}/${kind}/${ref ?? ""}`;
}

export function resultsAfterEdit(original: Step[], steps: Step[], results: StepResult[]) {
  const actions = new Set(original.map(stepActionKey));
  const kept = new Set(steps.filter(s => actions.has(stepActionKey(s))).map(s => s.id));
  return results.filter(r => kept.has(r.id));
}

export function entryRef({ id, period, revision, runRevision, day }: DayEntry) {
  return { id, period, revision, runRevision, day };
}

export function scheduledTime(plan: RoutinePlan, period: string) {
  const defaults: Record<string, string> = { Jutro: "05:00", Prepodne: "09:00", Posao: "09:00", Popodne: "13:00", Trening: "17:00", Veče: "19:00" };
  return plan.time || defaults[period] || "00:00";
}

export function routineDay(now: Date, templates: Routine[], runs: RoutineRun[]): RoutineDay {
  const day = belgradeDayKey(now);
  const weekday = weekdayBit(belgradeCalendarDate(now));
  const available = templates.filter(r => !r.archived);
  const byRoutine = new Map(runs.filter(r => r.day === day).map(r => [r.routineId, r]));
  const selected = new Map([...byRoutine.values()].filter(r => r.selected).map(r => [r.period, r.routineId]));
  const entries: DayEntry[] = [];
  for (const r of available) {
    const choice = selected.get(r.period);
    if (choice ? choice !== r.id : !r.active || !(r.plan.days & weekday)) continue;
    // An archived alternative can reveal a previously started default routine.
    const run = byRoutine.get(r.id);
    entries.push({
      day, id: r.id, period: r.period, plan: run?.plan ?? r.plan, revision: r.revision,
      runRevision: run?.revision ?? 0, startedAt: run?.startedAt ?? null, custom: run?.custom ?? false, results: run?.results ?? [],
    });
  }
  const time = (e: DayEntry) => scheduledTime(e.plan, e.period);
  entries.sort((a, b) => time(a).localeCompare(time(b)));
  const clock = belgradeClock.format(now);
  const open = entries.filter(e => pendingSteps(e).length);
  const started = open.filter(e => e.startedAt).sort((a, b) =>
    byRoutine.get(b.id)!.updatedAt.getTime() - byRoutine.get(a.id)!.updatedAt.getTime());
  const suggested = started[0] ?? open.filter(e => time(e) <= clock).at(-1) ?? open[0] ?? entries.at(-1);
  return {
    day, entries, suggested: suggested?.period,
    choices: available.map(({ id, period, revision, active, plan }) => ({ id, period, revision, active, title: plan.title })),
  };
}
