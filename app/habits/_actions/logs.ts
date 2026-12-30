"use server";

import { and, eq } from "drizzle-orm";
import { db, type DbTransaction } from "@/db";
import { habit, habitLog } from "@/db/schema/habits";
import { canLogHabit } from "@/lib/habits/status";
import { belgradeDayKey } from "@/lib/day";
import {
  upsertLogSchema,
  deleteLogSchema,
  type UpsertLogInput,
  type DeleteLogInput,
} from "@/lib/validation/habits";
import { revalidateHabitRoutes } from "./_revalidate";
import { hasHabitAccess } from "./_access";

type ActionResult<T = void> = { ok: true; data: T } | { ok: false; error: string };

function fail(error: string): ActionResult<never> {
  return { ok: false, error };
}

async function writeLog({ habitId, date }: DeleteLogInput, write: (tx: DbTransaction) => Promise<unknown>): Promise<ActionResult> {
  if (!await hasHabitAccess()) return fail("Prijavi se ponovo.");
  const saved = await db.transaction(async tx => {
    const [row] = await tx.select().from(habit).where(eq(habit.id, habitId)).for("share");
    const today = belgradeDayKey(new Date());
    if (!row || date > today || !canLogHabit(row, today) || !canLogHabit(row, date)) return false;
    await write(tx);
    return true;
  });
  if (!saved) return fail("Navika nije aktivna za ovaj datum. Osveži stranicu.");
  revalidateHabitRoutes();
  return { ok: true, data: undefined };
}

export async function upsertLog(input: UpsertLogInput): Promise<ActionResult> {
  const parsed = upsertLogSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Unos nije ispravan.");
  const { habitId, date, count } = parsed.data;

  return writeLog(parsed.data, tx => tx
    .insert(habitLog)
    .values({ habitId, date, count })
    .onConflictDoUpdate({
      target: [habitLog.habitId, habitLog.date],
      set: { count },
    }));
}

export async function deleteLog(input: DeleteLogInput): Promise<ActionResult> {
  const parsed = deleteLogSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Unos nije ispravan.");
  const { habitId, date } = parsed.data;

  return writeLog(parsed.data, tx => tx
    .delete(habitLog)
    .where(and(eq(habitLog.habitId, habitId), eq(habitLog.date, date))));
}
