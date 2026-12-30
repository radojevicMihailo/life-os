import { getDay } from "date-fns";
import type { Habit } from "@/db/schema/habits";
import { inactiveOn } from "./status";

export const WEEKDAY_LABELS = ["Pon", "Uto", "Sre", "Čet", "Pet", "Sub", "Ned"] as const;

export const ALL_WEEKDAYS_MASK = 127;

export function weekdayIndexMonFirst(date: Date): number {
  const d = getDay(date);
  return d === 0 ? 6 : d - 1;
}

export function weekdayBit(date: Date): number {
  return 1 << weekdayIndexMonFirst(date);
}

export function maskHasWeekday(mask: number, date: Date): boolean {
  return (mask & weekdayBit(date)) !== 0;
}

export function toggleWeekday(mask: number, idx: number): number {
  return mask ^ (1 << idx);
}

export function isInRange(habit: Habit, isoDate: string): boolean {
  if (isoDate < habit.startDate) return false;
  if (habit.endDate && isoDate > habit.endDate) return false;
  return true;
}

export function isScheduledOn(habit: Habit, date: Date, isoDate: string, met = false): boolean {
  if (!isInRange(habit, isoDate)) return false;
  // A result entered before pausing on the same day still counts.
  if (!met && inactiveOn(habit, isoDate)) return false;
  if (habit.cadence === "weekdays") return maskHasWeekday(habit.weekdays, date);
  return true;
}

// Show extra logs from routines without adding days to the streak schedule.
export function isScheduledOrLogged(habit: Habit, date: Date, isoDate: string, count: number | undefined): boolean {
  return (count ?? 0) > 0 ? isInRange(habit, isoDate) : isScheduledOn(habit, date, isoDate);
}
