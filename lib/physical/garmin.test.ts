import { describe, expect, it } from "vitest";
import { workoutPlanPayloadSchema } from "@/lib/validation/physical";
import { draftFromPlan, planFromActivity } from "./drafts";
import { importConflict, parseGarminWorkout, toPlanBlocks } from "./garmin";

const bench = {
  type: "ExecutableStepDTO",
  stepType: { stepTypeKey: "interval" },
  exerciseName: "BARBELL_BENCH_PRESS",
  endCondition: { conditionTypeKey: "lap.button" },
  weightUnit: { unitKey: "kilogram", factor: 1000 },
  weightValue: 60,
};
const rest = {
  stepType: { stepTypeKey: "rest" },
  endCondition: { conditionTypeKey: "lap.button" },
};
const repeat = (steps: unknown[], n = 2) => ({
  type: "RepeatGroupDTO", numberOfIterations: n, workoutSteps: steps,
  stepType: { stepTypeKey: "repeat" }, endCondition: { conditionTypeKey: "iterations" },
});
function workout(...steps: unknown[]) {
  return {
    workoutId: 345, workoutName: "Push", description: "Ponedeljak", ownerId: 456,
    sportType: { sportTypeKey: "strength_training", sportTypeId: 5 },
    workoutSegments: [{ workoutSteps: steps }],
  };
}

describe("Garmin Connect strength plans", () => {
  it("keeps different loads and both LAP transitions per set without copying account fields", () => {
    const plan = parseGarminWorkout(workout(bench, rest, { ...bench, weightValue: 72.5, description: "8 pon." }, rest));
    expect(plan).toEqual({
      garminWorkoutId: "345", name: "Push", notes: "Ponedeljak",
      exercises: [{ name: "Barbell Bench Press", sets: [
        { weightKg: 60, end: "lap", rest: "lap" },
        { weightKg: 72.5, end: "lap", rest: "lap", note: "8 pon." },
      ] }],
    });
  });

  it("expands repeats in order and omits only the skipped final rest", () => {
    const row = { ...bench, exerciseName: "ROW", weightUnit: { unitKey: "pound" }, weightValue: 100,
      endCondition: { conditionTypeKey: "reps" }, endConditionValue: 10 };
    const timed = { ...rest, endCondition: { conditionTypeKey: "time" }, endConditionValue: 90 };
    const plan = parseGarminWorkout(workout({ ...repeat([bench, row, timed]), skipLastRestStep: true }));
    expect(plan.exercises.map(e => e.name)).toEqual(["Barbell Bench Press", "Row", "Barbell Bench Press", "Row"]);
    expect(plan.exercises[1].sets).toEqual([{ end: { reps: 10 }, weightKg: 45.36, rest: 90 }]);
    expect(plan.exercises[3].sets).toEqual([{ end: { reps: 10 }, weightKg: 45.36 }]);
  });

  it("keeps timed and repeated targets through validation and template editing without logging results", () => {
    const exerciseId = crypto.randomUUID();
    const plank = { ...bench, exerciseName: "PLANK", weightValue: null, weightUnit: null,
      endCondition: { conditionTypeKey: "time" }, endConditionValue: 45 };
    const plan = parseGarminWorkout(workout(repeat([plank, rest])));
    const blocks = toPlanBlocks(plan, [exerciseId]);
    const saved = workoutPlanPayloadSchema.parse({ name: plan.name, blocks }).blocks!;
    expect(saved.garminWorkoutId).toBe("345");
    const draft = draftFromPlan({ name: plan.name, notes: null, tagIds: [], blocks: saved }, new Date());
    expect(draft.blocks).toHaveLength(1);
    expect(draft.blocks[0]).toMatchObject({
      kind: "exercise", exerciseId, values: {}, details: {
        status: "pending", targets: { setCount: { min: 2, max: 2 } },
        setTargets: [{ end: { seconds: 45 }, rest: "lap" }, { end: { seconds: 45 }, rest: "lap" }],
      },
    });
    expect(planFromActivity(draft, false).items).toEqual(saved.items);
    draft.blocks[0].details.status = "done";
    draft.blocks[0].values.sets = [{ durationSec: 50 }];
    expect(planFromActivity(draft, true).items[0].details.setTargets).toBeUndefined();
  });

  it("rejects activities, other sports, unsupported units and incomplete plans without dropping steps", () => {
    expect(() => parseGarminWorkout({ activityId: 55 })).toThrow();
    expect(() => parseGarminWorkout({ ...workout(bench), sportType: { sportTypeKey: "running" } })).toThrow();
    expect(() => parseGarminWorkout(workout(bench, { ...bench, weightUnit: { unitKey: "percent" } }))).toThrow();
    expect(() => parseGarminWorkout(workout(bench, { ...bench, endCondition: { conditionTypeKey: "distance" } }))).toThrow();
    expect(() => parseGarminWorkout(workout(rest))).toThrow();
  });

  it("rejects excessive nested repeats before expanding them into memory", () => {
    expect(() => parseGarminWorkout(workout(repeat([repeat([bench], 99)], 99)))).toThrow();
  });
});

it("allows replacement only for the same Garmin ID after an explicit selection", () => {
  const plan = parseGarminWorkout(workout(bench));
  const existing = { id: "a", name: "Lokalno ime", garminWorkoutId: "345" };
  expect(importConflict([existing], { plan })).toBeTruthy();
  expect(importConflict([existing], { plan, replaceId: "a" })).toBeNull();
  expect(importConflict([existing], { plan, replaceId: "b" })).toBeTruthy();
  expect(importConflict([{ ...existing, garminWorkoutId: "346" }], { plan, replaceId: "a" })).toBeTruthy();
  expect(importConflict([{ id: "b", name: "  PUSH  " }], { plan })).toBeTruthy();
  expect(importConflict([], { plan })).toBeNull();
});
