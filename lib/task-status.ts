import "server-only";
import { eq, sql } from "drizzle-orm";
import type { DbTransaction } from "@/db";
import { task, taskContext, type TaskStatus } from "@/db/schema/tasks";
import { recurrenceDates } from "@/lib/task-recurrence";
import { belgradeDayKey } from "@/lib/day";

export async function changeTaskStatus(tx: DbTransaction, id: string, status: TaskStatus, routineDay?: string) {
  const [existing] = await tx.select().from(task).where(eq(task.id, id)).for("update");
  if (!existing) return "Zadatak nije pronađen.";
  if (routineDay) {
    if (existing.status === "canceled") return "Zadatak je otkazan. Izmeni korak ili ga preskoči.";
    const scheduled = existing.actionAt ?? existing.dueAt;
    if (existing.recurrence && scheduled && belgradeDayKey(scheduled) > routineDay) {
      return "Sledeće ponavljanje je drugog dana. Preskoči korak ili promeni vezu.";
    }
  }
  if (status === "done" && existing.status !== "done" && existing.recurrence) {
    const [completed] = await tx.insert(task).values({
      title: existing.title, notes: existing.notes, projectId: existing.projectId,
      parentTaskId: existing.parentTaskId, priorityId: existing.priorityId,
      status: "done", actionAt: existing.actionAt, actionEndAt: existing.actionEndAt,
      dueAt: existing.dueAt, recurrenceParentId: existing.id,
    }).returning({ id: task.id });
    const links = await tx.select().from(taskContext).where(eq(taskContext.taskId, id));
    if (links.length) await tx.insert(taskContext).values(links.map((link) => ({ taskId: completed.id, contextId: link.contextId })));
    await tx.update(task).set({
      ...recurrenceDates({ ...existing, recurrence: existing.recurrence }),
      updatedAt: sql`now()`,
    }).where(eq(task.id, id));
  } else {
    await tx.update(task).set({ status, updatedAt: sql`now()` }).where(eq(task.id, id));
  }
  return null;
}
