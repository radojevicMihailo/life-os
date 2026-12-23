import { isDeepStrictEqual } from "node:util";
import { belgradeClock, belgradeDayBounds } from "@/lib/day";
import type { RoutineCommand, RoutinePlan, StepResult } from "./model";
import { clockMinutes, pendingSteps } from "./model";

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
  state: { plan: RoutinePlan; results: StepResult[]; startedAt: Date | null; custom: boolean },
  command: Extract<RoutineCommand, { runRevision: number }>,
  now: Date,
) {
  const { plan, results, startedAt, custom } = state;
  const [next, ...remaining] = pendingSteps(state);
  if (command.action === "today") {
    if (startedAt && command.schedule) throw new RoutineError(staleMessage);
    const resolved = new Set(results.map(r => r.id));
    const locked = plan.steps.filter(s => resolved.has(s.id));
    if (!isDeepStrictEqual(command.steps.filter(s => resolved.has(s.id)), locked)) {
      throw new RoutineError("Zabeležene korake nije moguće promeniti.");
    }
    const purpose = command.purpose ?? plan.purpose;
    return { results, startedAt, plan: { ...plan, ...command.schedule, steps: command.steps, purpose }, custom: true };
  }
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
