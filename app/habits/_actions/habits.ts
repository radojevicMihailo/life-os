"use server";

import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { habit, type HabitStatus } from "@/db/schema/habits";
import { belgradeDayKey } from "@/lib/day";
import { statusChange } from "@/lib/habits/status";
import {
  changeHabitStatusSchema,
  createHabitSchema,
  updateHabitSchema,
  type CreateHabitInput,
  type UpdateHabitInput,
} from "@/lib/validation/habits";
import { revalidateHabitRoutes } from "./_revalidate";
import { hasHabitAccess } from "./_access";

type ActionResult<T = void> = { ok: true; data: T } | { ok: false; error: string };

function fail(error: string): ActionResult<never> {
  return { ok: false, error };
}

export async function createHabit(
  input: CreateHabitInput,
): Promise<ActionResult<{ id: string }>> {
  if (!await hasHabitAccess()) return fail("Prijavi se ponovo.");
  const parsed = createHabitSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Unos nije ispravan.");

  const v = parsed.data;
  const [row] = await db
    .insert(habit)
    .values({
      title: v.title,
      description: v.description ?? null,
      kind: v.kind,
      targetCount: v.targetCount,
      unit: v.unit ?? null,
      cadence: v.cadence,
      weeklyTarget: v.weeklyTarget,
      weekdays: v.weekdays,
      startDate: v.startDate,
      endDate: v.endDate ?? null,
      status: v.status ?? "active",
      inactiveSince: v.status && v.status !== "active" ? belgradeDayKey(new Date()) : null,
    })
    .returning({ id: habit.id });

  revalidateHabitRoutes();
  return { ok: true, data: { id: row.id } };
}

export async function updateHabit(input: UpdateHabitInput): Promise<ActionResult> {
  if (!await hasHabitAccess()) return fail("Prijavi se ponovo.");
  const parsed = updateHabitSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Unos nije ispravan.");
  const { id, status, ...patch } = parsed.data;
  return saveChange(id, status, { ...patch, description: patch.description ?? null, unit: patch.unit ?? null, endDate: patch.endDate ?? null });
}

export async function changeHabitStatus(id: string, status: HabitStatus): Promise<ActionResult> {
  if (!await hasHabitAccess()) return fail("Prijavi se ponovo.");
  const parsed = changeHabitStatusSchema.safeParse({ id, status });
  if (!parsed.success) return fail("Proveri izabrani status.");
  return saveChange(id, status);
}

async function saveChange(id: string, status?: HabitStatus, details?: Omit<UpdateHabitInput, "id" | "status">): Promise<ActionResult> {
  const saved = await db.transaction(async tx => {
    const [current] = await tx.select().from(habit).where(eq(habit.id, id)).for("update");
    if (!current || (current.archivedAt && status)) return false;
    const change = status ? statusChange(current, status, belgradeDayKey(new Date())) : {};
    await tx.update(habit).set({ ...change, ...details, updatedAt: sql`now()` }).where(eq(habit.id, id));
    return true;
  });
  if (!saved) return fail("Navika više nije dostupna. Osveži stranicu.");

  revalidateHabitRoutes({ habitId: id });
  return { ok: true, data: undefined };
}

export async function archiveHabit(id: string): Promise<ActionResult> {
  if (!await hasHabitAccess()) return fail("Prijavi se ponovo.");
  await db
    .update(habit)
    .set({ archivedAt: sql`now()`, updatedAt: sql`now()` })
    .where(eq(habit.id, id));
  revalidateHabitRoutes({ habitId: id });
  return { ok: true, data: undefined };
}

export async function unarchiveHabit(id: string): Promise<ActionResult> {
  if (!await hasHabitAccess()) return fail("Prijavi se ponovo.");
  await db
    .update(habit)
    .set({ archivedAt: null, updatedAt: sql`now()` })
    .where(eq(habit.id, id));
  revalidateHabitRoutes({ habitId: id });
  return { ok: true, data: undefined };
}

export async function deleteHabit(id: string): Promise<ActionResult> {
  if (!await hasHabitAccess()) return fail("Prijavi se ponovo.");
  await db.delete(habit).where(eq(habit.id, id));
  revalidateHabitRoutes({ habitId: id });
  return { ok: true, data: undefined };
}
