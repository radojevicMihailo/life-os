import "server-only";
import { and, desc, eq, gte, inArray, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import { db, type DbTransaction } from "@/db";
import { routine, routineRun, type Routine } from "@/db/schema/routines";
import { habit, habitLog } from "@/db/schema/habits";
import { task } from "@/db/schema/tasks";
import { workoutPlan } from "@/db/schema/physical";
import { mealTemplate } from "@/db/schema/meals";
import { belgradeDayKey } from "@/lib/day";
import { canLogHabit } from "@/lib/habits/status";
import { changeTaskStatus } from "@/lib/task-status";
import { logMealTemplate } from "@/lib/meals/log-template";
import { pendingSteps, routineDay, stepActionKey, type Catalog, type RoutineCommand, type Step } from "./model";
import { RoutineError, staleMessage, updateProgress } from "./progress";

export async function loadRoutines(now: Date, includeArchived = false) {
  const [templates, runs] = await db.transaction(async tx => {
    const templates = await tx.select().from(routine).where(includeArchived ? undefined : eq(routine.archived, false))
      .orderBy(routine.createdAt, routine.id);
    const runs = await tx.select().from(routineRun).where(eq(routineRun.day, belgradeDayKey(now)));
    return [templates, runs] as const;
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
  return { templates, today: routineDay(now, templates, runs) };
}

export const historyPageSize = 20;
export function loadHistory(page: number) {
  return db.select().from(routineRun).where(isNotNull(routineRun.startedAt))
    .orderBy(desc(routineRun.day), desc(routineRun.startedAt), desc(routineRun.id))
    .limit(historyPageSize + 1).offset((page - 1) * historyPageSize);
}

export function loadHabitOptions(day: string, ids?: string[]) {
  return db.select({
    id: habit.id, name: habit.title, kind: habit.kind, targetCount: habit.targetCount, unit: habit.unit,
  }).from(habit).where(and(
    isNull(habit.archivedAt), eq(habit.status, "active"), lte(habit.startDate, day), or(isNull(habit.endDate), gte(habit.endDate, day)),
    ids && inArray(habit.id, ids),
  )).orderBy(habit.title);
}

export async function loadCatalog(now = new Date()): Promise<Catalog> {
  const [habits, tasks, plans, meals] = await Promise.all([
    loadHabitOptions(belgradeDayKey(now)),
    db.select({ id: task.id, name: task.title }).from(task).where(inArray(task.status, ["backlog", "in_progress"])).orderBy(task.title),
    db.select({ id: workoutPlan.id, name: workoutPlan.name }).from(workoutPlan).where(isNull(workoutPlan.archivedAt)).orderBy(workoutPlan.name),
    db.select({ id: mealTemplate.id, name: mealTemplate.name }).from(mealTemplate).orderBy(mealTemplate.name),
  ]);
  return { habit: habits, task: tasks, workout: plans, meal: meals };
}

async function completeLink(tx: DbTransaction, step: Step, day: string) {
  const id = step.ref;
  if (!id) return;
  if (step.kind === "habit") {
    const [row] = await tx.select().from(habit).where(and(eq(habit.id, id), isNull(habit.archivedAt))).for("share");
    if (!row || !canLogHabit(row, day)) {
      throw new RoutineError("Navika nije aktivna. Izmeni ili preskoči korak.");
    }
    const increment = row.kind === "count" && step.habitMode !== "target";
    const count = row.kind === "count" && !increment ? row.targetCount : 1;
    await tx.insert(habitLog).values({ habitId: id, date: day, count }).onConflictDoUpdate({
      target: [habitLog.habitId, habitLog.date],
      set: { count: increment ? sql`least(${habitLog.count} + 1, 1000000)` : sql`greatest(${habitLog.count}, ${count})` },
    });
  } else if (step.kind === "task") {
    const error = await changeTaskStatus(tx, id, "done", day);
    if (error) throw new RoutineError(error);
  } else if (step.kind === "meal") {
    const result = await logMealTemplate(tx, id, day);
    if ("error" in result) throw new RoutineError(result.error);
  }
}

async function clearActive(tx: DbTransaction, period: string) {
  await tx.update(routine).set({ active: false, revision: sql`${routine.revision} + 1` })
    .where(and(eq(routine.period, period), eq(routine.active, true)));
}

async function findTemplate(tx: DbTransaction, target: Pick<Routine, "id" | "revision">) {
  const [r] = await tx.select().from(routine).where(and(eq(routine.id, target.id), eq(routine.revision, target.revision)));
  if (!r) throw new RoutineError(staleMessage);
  return r;
}

// One user's choices span more than one row. Serialize the short writes (including
// first starts), then check the version the device actually saw before logging anything.
export async function applyRoutineCommand(command: RoutineCommand, now = new Date()) {
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(91724021)`);
    const day = belgradeDayKey(now);
    if ("day" in command && command.day !== day) throw new RoutineError("Počeo je novi dan. Osveži stranicu.");
    if (command.action === "save") {
      const { target, period, active, plan } = command;
      const existing = target && await findTemplate(tx, target);
      if (existing?.archived) throw new RoutineError(staleMessage);
      if (existing && existing.period !== period) {
        const [occupied] = await tx.select({ id: routineRun.id }).from(routineRun)
          .where(and(eq(routineRun.day, day), eq(routineRun.period, period), eq(routineRun.selected, true)));
        await tx.update(routineRun).set({
          period, selected: occupied ? false : routineRun.selected, revision: sql`${routineRun.revision} + 1`,
        }).where(and(eq(routineRun.day, day), eq(routineRun.routineId, existing.id)));
      }
      if (active && (!existing?.active || existing.period !== period)) await clearActive(tx, period);
      const values = { period, plan, active };
      if (existing) {
        await tx.update(routine).set({ ...values, revision: existing.revision + 1 }).where(eq(routine.id, existing.id));
      } else {
        await tx.insert(routine).values(values);
      }
      return;
    }
    const r = await findTemplate(tx, command);
    if (r.archived !== (command.action === "restore")) throw new RoutineError(staleMessage);
    const slot = and(eq(routineRun.day, day), eq(routineRun.period, r.period));
    if (!("day" in command)) {
      const active = command.action === "activate";
      const archived = command.action === "archive";
      if (active) await clearActive(tx, r.period);
      if (archived) {
        await tx.update(routineRun).set({ selected: false, revision: sql`${routineRun.revision} + 1` })
          .where(and(slot, eq(routineRun.routineId, r.id)));
      }
      await tx.update(routine).set({ active, archived, revision: r.revision + 1 }).where(eq(routine.id, r.id));
      return;
    }
    const runs = await tx.select().from(routineRun).where(slot);
    const run = runs.find(row => row.routineId === r.id);
    if (command.action === "choose") {
      if (run?.selected) return;
      await tx.update(routineRun).set({ selected: false, revision: sql`${routineRun.revision} + 1` })
        .where(and(slot, eq(routineRun.selected, true)));
      if (run) {
        await tx.update(routineRun).set({ selected: true, updatedAt: now, revision: run.revision + 1 }).where(eq(routineRun.id, run.id));
      } else {
        await tx.insert(routineRun).values({ day, period: r.period, routineId: r.id, plan: r.plan, custom: true });
      }
      return;
    }

    const entry = routineDay(now, [r], runs).entries[0];
    if (!entry || entry.id !== r.id || entry.period !== command.period || entry.runRevision !== command.runRevision) {
      throw new RoutineError(staleMessage);
    }
    const patch = updateProgress(entry, command, now);
    // Undoing a result does not undo the meal, habit or task. Remember the original
    // links before dropping the results, including runs started before this feature.
    if (patch.results.length < entry.results.length) {
      const done = new Set(entry.results.filter(r => r.status === "done").map(r => r.id));
      const recorded = new Set(entry.plan.recordedLinks);
      for (const step of entry.plan.steps) {
        if (done.has(step.id) && step.ref && step.kind !== "workout") recorded.add(stepActionKey(step));
      }
      if (recorded.size) patch.plan = { ...patch.plan, recordedLinks: [...recorded] };
    }
    const step = command.action === "done" ? pendingSteps(entry)[0] : null;
    const linked = step && !entry.plan.recordedLinks?.includes(stepActionKey(step)) ? step : null;
    if (linked) await completeLink(tx, linked, day);
    if (run) {
      await tx.update(routineRun).set({ ...patch, selected: true, updatedAt: now, revision: run.revision + 1 }).where(eq(routineRun.id, run.id));
    } else {
      await tx.insert(routineRun).values({ ...patch, day, period: r.period, routineId: r.id, updatedAt: now });
    }
    return linked;
  });
}
