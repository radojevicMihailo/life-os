import { addDays, parseISO } from "date-fns";
import type { Habit, HabitStatus } from "@/db/schema/habits";
import { isoDate } from "./date";

export const statusLabels = {
  active: "Aktivna", paused: "Pauzirana", completed: "Završena", scheduled: "Zakazana",
};

export function habitStatus(habit: Pick<Habit, "status" | "startDate" | "endDate">, day: string): HabitStatus | "scheduled" {
  if (habit.endDate && habit.endDate < day) return "completed";
  if (habit.status === "completed" || habit.status === "paused") return habit.status;
  return habit.startDate > day ? "scheduled" : "active";
}

export function trackingEnd(habit: Habit) {
  if (!habit.inactiveSince) return habit.endDate;
  return habit.endDate && habit.endDate < habit.inactiveSince ? habit.endDate : habit.inactiveSince;
}

export function inactiveOn(habit: Habit, day: string) {
  return !!(habit.inactiveSince && day >= habit.inactiveSince)
    || !!habit.breaks?.some(period => day >= period.from && day < period.until);
}

export function canLogHabit(habit: Habit, day: string) {
  return !habit.archivedAt && habitStatus(habit, day) === "active" && !inactiveOn(habit, day);
}

// A pause and a manual finish both stop tracking immediately. Keep a single
// gap across changes between them. The first day back is tracked again.
export function statusChange(habit: Habit, status: HabitStatus, day: string) {
  const expired = habit.endDate && habit.endDate < day ? habit.endDate : null;
  const from = habit.inactiveSince ?? (expired ? isoDate(addDays(parseISO(expired), 1)) : day);
  const active = status === "active";
  return {
    status,
    startDate: active && habit.startDate > day ? day : habit.startDate,
    endDate: expired && status !== "completed" ? null : habit.endDate,
    inactiveSince: active ? null : from,
    breaks: active && from < day ? [...habit.breaks, { from, until: day }] : habit.breaks,
  };
}
