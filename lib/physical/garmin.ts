import { z } from "zod";
import { garminWorkoutIdSchema, plannedSetsSchema } from "./trainingSchemas";
import type { PlanBlocks, PlannedSet } from "./types";

const maxSteps = 400;
export const maxGarminPlans = 20;
const text = z.string().trim().min(1);
const workout = z.object({
  workoutId: z.union([garminWorkoutIdSchema, z.number().int().positive()]).nullish(),
  workoutName: text.max(200),
  description: z.string().trim().max(10000).nullish(),
  sportType: z.object({ sportTypeKey: text }),
  workoutSegments: z.array(z.object({
    workoutSteps: z.array(z.unknown()).min(1).max(maxSteps),
  })).min(1).max(20),
});
const step = z.object({
  stepType: z.object({ stepTypeKey: text }),
  exerciseName: z.string().trim().nullish(),
  category: z.string().trim().nullish(),
  description: z.string().trim().max(2000).nullish(),
  endCondition: z.object({ conditionTypeKey: text }).nullish(),
  endConditionValue: z.number().nullish(),
  weightValue: z.number().nonnegative().nullish(),
  weightUnit: z.object({ unitKey: text }).nullish(),
  numberOfIterations: z.number().int().nullish(),
  skipLastRestStep: z.boolean().nullish(),
  workoutSteps: z.array(z.unknown()).max(maxSteps).nullish(),
});
type Step = z.infer<typeof step>;

// Only the fields reviewed in the browser go to the server. The export can
// also contain the Garmin account profile, audio and other unrelated data.
const planSchema = z.object({
  garminWorkoutId: garminWorkoutIdSchema.optional(),
  name: text.max(200),
  notes: z.string().max(10000).nullable(),
  exercises: z.array(z.object({
    name: text.max(120),
    sets: plannedSetsSchema,
    exerciseId: z.uuid().optional(),
  })).min(1).max(maxSteps),
}).refine(plan => plan.exercises.reduce((n, e) => n + e.sets.length, 0) <= maxSteps);
export type GarminPlan = z.infer<typeof planSchema>;
export const garminImportSchema = z.array(z.object({
  plan: planSchema,
  replaceId: z.uuid().optional(),
})).min(1).max(maxGarminPlans);

function isRest(s: Step) {
  return ["rest", "recovery", "recover"].includes(s.stepType.stepTypeKey);
}

function expand(steps: unknown[], depth = 0): Step[] {
  if (depth > 5) throw new Error("Previše ugnježdenih grupa vežbi.");
  const result: Step[] = [];
  for (const raw of steps) {
    const parsed = step.safeParse(raw);
    if (!parsed.success) throw new Error("Neispravan korak u Garmin treningu.");
    const s = parsed.data;
    if (s.stepType.stepTypeKey === "repeat") {
      const times = s.numberOfIterations ?? s.endConditionValue;
      if (!s.workoutSteps?.length || !times || !Number.isInteger(times) || times < 1 || times > 99 ||
          (s.endCondition && s.endCondition.conditionTypeKey !== "iterations")) {
        throw new Error("Grupa vežbi mora imati zadat broj ponavljanja.");
      }
      const body = expand(s.workoutSteps, depth + 1);
      if (result.length + times * body.length > maxSteps) throw new Error("Previše koraka u treningu.");
      for (let i = 0; i < times; i++) result.push(...body);
      if (s.skipLastRestStep && isRest(body[body.length - 1])) result.pop();
    } else {
      result.push(s);
    }
    if (result.length > maxSteps) throw new Error("Previše koraka u treningu.");
  }
  return result;
}

function end(s: Step): PlannedSet["end"] {
  const condition = s.endCondition?.conditionTypeKey;
  if (condition === "lap.button") return "lap";
  const value = s.endConditionValue;
  if (value && value > 0 && Number.isSafeInteger(value)) {
    if (condition === "reps") return { reps: value };
    if (condition === "time" || condition === "fixed.rest") return { seconds: value };
  }
  throw new Error("Za kraj koraka podržani su LAP, vreme i broj ponavljanja.");
}

function weightKg(s: Step) {
  if (!s.weightValue) return undefined;
  switch (s.weightUnit?.unitKey.toLowerCase()) {
    case "kilogram": case "kg": return s.weightValue;
    case "pound": case "lb": case "lbs": return Math.round(s.weightValue * 0.45359237 * 100) / 100;
    case "gram": case "g": return s.weightValue / 1000;
    default: throw new Error("Nepoznata jedinica težine. U Garminu proveri težine po serijama.");
  }
}

function exerciseName(s: Step) {
  const name = s.exerciseName || s.category;
  if (name && name !== "UNKNOWN") {
    if (name !== name.toUpperCase()) return name;
    return name.replaceAll("_", " ").trim().toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());
  }
  if (s.stepType.stepTypeKey === "warmup") return "Zagrevanje";
  if (s.stepType.stepTypeKey === "cooldown") return "Rashlađivanje";
  throw new Error("Nedostaje naziv vežbe. Izaberi vežbu u Garmin Connectu i ponovo izvezi trening.");
}

export function parseGarminWorkout(raw: unknown): GarminPlan {
  const parsed = workout.safeParse(raw);
  if (!parsed.success) throw new Error("Izaberi JSON plana iz Garmin Connect → Workouts.");
  const data = parsed.data;
  if (data.sportType.sportTypeKey !== "strength_training") {
    throw new Error("Uvoz podržava samo Garmin treninge snage (Strength).");
  }
  const exercises: GarminPlan["exercises"] = [];
  let total = 0;
  for (const segment of data.workoutSegments) {
    const steps = expand(segment.workoutSteps);
    total += steps.length;
    if (total > maxSteps) throw new Error("Previše koraka u treningu.");
    for (const s of steps) {
      const last = exercises.at(-1);
      const target = end(s);
      if (isRest(s)) {
        const previous = last?.sets.at(-1);
        if (!previous || previous.rest != null || (target !== "lap" && !("seconds" in target))) {
          throw new Error("Pauza treba da sledi posle serije i traje do LAP ili zadatog vremena.");
        }
        previous.rest = target === "lap" ? "lap" : target.seconds;
        if (s.description) previous.restNote = s.description;
        continue;
      }
      const name = exerciseName(s);
      const phase = s.stepType.stepTypeKey;
      const set: PlannedSet = { end: target };
      const kg = weightKg(s);
      if (kg != null) set.weightKg = kg;
      if (s.description) set.note = s.description;
      if (phase === "warmup" || phase === "cooldown") set.phase = phase;
      // Merge adjacent sets only. A circuit A, B, A, B must keep that order.
      if (last?.name === name && last.sets.length < 99) last.sets.push(set);
      else exercises.push({ name, sets: [set] });
    }
  }
  const result = planSchema.safeParse({
    garminWorkoutId: data.workoutId?.toString(),
    name: data.workoutName,
    notes: data.description || null,
    exercises,
  });
  if (!result.success) throw new Error("Proveri nazive vežbi i serije u Garmin treningu.");
  return result.data;
}

export function toPlanBlocks(plan: GarminPlan, exerciseIds: string[]): PlanBlocks {
  return {
    version: 1,
    garminWorkoutId: plan.garminWorkoutId,
    items: plan.exercises.map(({ sets }, sortOrder) => ({
      kind: "exercise",
      sortOrder,
      exerciseId: exerciseIds[sortOrder],
      tagIds: [],
      values: {},
      details: {
        version: 1, label: null, note: null, optional: false, restSec: null, linkNext: false,
        setTargets: sets,
        targets: { setCount: { min: sets.length, max: sets.length } },
      },
    })),
  };
}

export type PlanIdentity = { id: string; name: string; garminWorkoutId?: string };
export type GarminImport = z.infer<typeof garminImportSchema>[number];

export function nameKey(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

export function importConflict(existing: PlanIdentity[], { plan, replaceId }: GarminImport) {
  const match = plan.garminWorkoutId && existing.find(p => p.garminWorkoutId === plan.garminWorkoutId);
  if (replaceId && (!match || match.id !== replaceId)) return "Plan se promenio. Osveži stranicu i pokušaj ponovo.";
  if (!replaceId && match) return "Ovaj Garmin plan je već uvezen.";
  if (existing.some(p => p.id !== replaceId && nameKey(p.name) === nameKey(plan.name))) {
    return "Plan sa ovim nazivom već postoji. Izaberi drugi naziv.";
  }
  return null;
}
