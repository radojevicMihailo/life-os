import { belgradeClock, belgradeDayBounds } from "@/lib/day";
import type { RoutineCommand, RoutineRunPlan, StepResult } from "./model";
import { clockMinutes, pendingSteps, resultsAfterEdit } from "./model";

export class RoutineError extends Error {}
export const staleMessage = "Rutina je u međuvremenu promenjena. Osveži stranicu i pokušaj ponovo.";

function routineStart(day: string, time: string | undefined, now: Date) {
  if (!time) return now;
  const offset = clockMinutes(time) * 60_000;
  const { start, end } = belgradeDayBounds(day);
  // Try both UTC offsets on clock-change days. A repeated time means the most recent occurrence.
  const candidates = [start.getTime() + offset, end.getTime() - 86_400_000 + offset]
    .map(ms => new Date(ms)).filter(date => belgradeClock.format(date) === time);
  if (!candidates.length) throw new RoutineError("To vreme danas ne postoji zbog pomeranja sata.");
  const actual = candidates.filter(date => date <= now).at(-1);
  if (!actual) throw new RoutineError("Početak rutine ne može biti u budućnosti.");
  return actual;
}

export function updateProgress(
  state: { plan: RoutineRunPlan; results: StepResult[]; startedAt: Date | null; custom: boolean },
  command: Extract<RoutineCommand, { runRevision: number }>,
  now: Date,
) {
  const { plan, results, startedAt, custom } = state;
  if (command.action === "today") {
    if ((startedAt && command.schedule) || (!startedAt && command.startTime)) throw new RoutineError(staleMessage);
    const { steps, title = plan.title, purpose = plan.purpose } = command;
    return {
      results: resultsAfterEdit(plan.steps, steps, results),
      startedAt: command.startTime ? routineStart(command.day, command.startTime, now) : startedAt,
      plan: { ...plan, ...command.schedule, steps, title, purpose }, custom: true,
    };
  }
  if (command.action === "restart") {
    if (!startedAt) throw new RoutineError(staleMessage);
    return { plan, results: [], startedAt: null, custom };
  }
  if (command.action === "undo") {
    const kept = results.filter(r => r.id !== command.stepId);
    if (!startedAt || kept.length === results.length) throw new RoutineError(staleMessage);
    return { plan, results: kept, startedAt, custom };
  }
  const [next, ...remaining] = pendingSteps(state);
  if (!next) throw new RoutineError(staleMessage);
  if (command.action === "start") {
    if (startedAt) throw new RoutineError(staleMessage);
    return { plan, results, startedAt: routineStart(command.day, command.startTime, now), custom };
  }
  const at = now.toISOString();
  if (command.action === "shorten") {
    const skipped = [next, ...remaining].filter(s => s.optional).map(s => ({ id: s.id, status: "skipped" as const, at }));
    if (!skipped.length) throw new RoutineError(staleMessage);
    return { plan, startedAt: startedAt ?? routineStart(command.day, command.startTime, now), custom: true, results: [...results, ...skipped] };
  }
  if (!startedAt || !("stepId" in command) || command.stepId !== next.id) throw new RoutineError(staleMessage);
  if (command.action === "later") {
    if (!remaining.length) throw new RoutineError("Ovo je poslednji korak.");
    const steps = [...plan.steps.filter(s => s.id !== next.id), next];
    return { plan: { ...plan, steps }, results, startedAt, custom: true };
  }
  const result: StepResult = { id: next.id, at, status: command.action === "done" ? "done" : "skipped" };
  return { plan, results: [...results, result], startedAt, custom };
}
