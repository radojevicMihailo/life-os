import { isNull, sql } from "drizzle-orm";
import { exercise, workoutPlan } from "@/db/schema/physical";
import { garminImportSchema, importConflict, nameKey, toPlanBlocks } from "./garmin";
import { saveWorkoutPlan, TrainingInputError, type PhysicalDb } from "./repository";

export async function saveGarminPlans(database: PhysicalDb, raw: unknown) {
  const parsed = garminImportSchema.safeParse(raw);
  if (!parsed.success) throw new TrainingInputError("Proveri izabrane Garmin planove i nazive vežbi.");
  return database.transaction(async tx => {
    // Use the same lock as saveWorkoutPlan and removeExercise so another import
    // cannot insert the same plan or remove a matched exercise during the batch.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(8192001)`);
    const rows = await tx.select({
      id: workoutPlan.id, name: workoutPlan.name, blocks: workoutPlan.blocks,
    }).from(workoutPlan).where(isNull(workoutPlan.archivedAt)).for("update");
    const existing = rows.map(p => ({ id: p.id, name: p.name, garminWorkoutId: p.blocks?.garminWorkoutId }));
    const selected = parsed.data;
    const names = new Set<string>(), sources = new Set<string>();
    for (const request of selected) {
      const { plan } = request;
      const conflict = importConflict(existing, request);
      if (conflict) throw new TrainingInputError(`${plan.name} — ${conflict}`);
      if (names.has(nameKey(plan.name)) || (plan.garminWorkoutId && sources.has(plan.garminWorkoutId))) {
        throw new TrainingInputError(`Plan „${plan.name}“ je izabran više puta.`);
      }
      names.add(nameKey(plan.name));
      if (plan.garminWorkoutId) sources.add(plan.garminWorkoutId);
    }

    const catalog = await tx.select().from(exercise);
    const byName = new Map(catalog.map(e => [nameKey(e.name), e]));
    const activeIds = new Set(catalog.filter(e => !e.archivedAt).map(e => e.id));
    const missing = new Map<string, string>();
    for (const { plan } of selected) {
      for (const item of plan.exercises) {
        if (item.exerciseId) {
          if (!activeIds.has(item.exerciseId)) throw new TrainingInputError(`Ponovo izaberi vežbu za „${item.name}“.`);
          continue;
        }
        const key = nameKey(item.name);
        const known = byName.get(key);
        if (known?.archivedAt) throw new TrainingInputError(`„${item.name}“ je arhivirana. Poveži je sa aktivnom vežbom.`);
        if (!known) missing.set(key, item.name);
      }
    }
    if (missing.size) {
      const added = await tx.insert(exercise).values([...missing.values()].map(name => ({ name }))).returning();
      for (const e of added) byName.set(nameKey(e.name), e);
    }

    const ids: string[] = [];
    for (const { plan, replaceId } of selected) {
      const exerciseIds = plan.exercises.map(e => e.exerciseId ?? byName.get(nameKey(e.name))!.id);
      const blocks = toPlanBlocks(plan, exerciseIds);
      if (replaceId) blocks.tagIds = rows.find(p => p.id === replaceId)?.blocks?.tagIds;
      ids.push(await saveWorkoutPlan(tx, { name: plan.name, notes: plan.notes, blocks }, replaceId));
    }
    return ids;
  });
}
