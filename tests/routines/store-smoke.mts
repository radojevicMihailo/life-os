import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migrate } from "../../scripts/migrate.mjs";
import { commandSchema, entryRef, pendingSteps, type RoutineCommand, type RoutinePlan } from "../../lib/routines/model";
import { collectRoutineReminders } from "../../lib/notifications/routines";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL required for disposable database test");
const admin = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
const name = "routine_test_" + randomBytes(8).toString("hex");
const url = new URL(process.env.DATABASE_URL);
url.pathname = "/" + name;
let pool: Pool | undefined;
let created = false;
try {
  await admin.query(`CREATE DATABASE "${name}"`);
  created = true;
  process.env.DATABASE_URL = url.toString();
  const database = (await import("../../db/pool")).pool;
  pool = database;
  await migrate(database);
  await migrate(database);
  const { applyRoutineCommand, loadRoutines, loadHistory, loadHabitOptions } = await import("../../lib/routines/store");
  const now = new Date("2026-12-20T06:50:00.000Z");
  const tomorrow = new Date("2026-12-20T23:00:00.000Z");
  const apply = (c: RoutineCommand, instant = now) => applyRoutineCommand(commandSchema.parse(c), instant);
  const read = async (instant = now) => (await loadRoutines(instant)).today;
  async function morning() {
    const entry = (await read()).entries.find(e => e.period === "Jutro");
    assert(entry);
    return entry;
  }
  const habit = randomUUID(), task = randomUUID(), meal = randomUUID();
  await database.query("INSERT INTO habits(id,title,kind,start_date) VALUES($1,'Voda','count','2026-01-01')", [habit]);
  await database.query("INSERT INTO tasks(id,title,recurrence,action_at) VALUES($1,'Planiranje',$2,$3)", [task, { freq: "daily", interval: 1 }, now]);
  await database.query("INSERT INTO meal_templates(id,name) VALUES($1,'Doručak')", [meal]);
  await database.query("INSERT INTO meal_template_items(template_id,food_name_snapshot,kcal_per_100g_snapshot,grams) VALUES($1,'Ovas',350,50)", [meal]);
  const plan: RoutinePlan = {
    title: "Standardno", icon: "coffee", color: "green", days: 127, time: "08:00", remind: true,
    purpose: "Mirno jutro.\nBez ometanja.",
    steps: (["habit", "task", "meal", "plain"] as const).map((kind, i) => ({
      id: randomUUID(), title: kind, optional: false, minutes: kind === "habit" ? null : 5, kind, ref: [habit, task, meal, null][i],
    })),
  };
  await apply({ action: "save", period: "JUTRO", plan, active: true, target: null });
  await apply({ action: "save", period: " Jutro ", plan: { ...plan, title: "Kratko", days: 1 }, active: false, target: null });
  await apply({ action: "save", period: "Veče", plan: { ...plan, title: "Večernja", time: "21:00" }, active: true, target: null });
  const first = await morning();
  assert.equal(first.plan.steps[0].minutes, null);
  assert.equal(first.plan.purpose, plan.purpose);
  assert.equal((await read()).entries.length, 2);
  const reminders = await collectRoutineReminders(database, now);
  assert.deepEqual(reminders.map(r => r.title), ["Standardno"]);
  assert.equal(reminders[0].url, "/routines/guide?routine=" + first.id);
  const variant = (await read()).choices.find(c => c.title === "Kratko")!;
  await apply({ action: "choose", day: first.day, id: variant.id, revision: variant.revision });
  const selected = await morning();
  assert.equal(selected.id, variant.id);
  assert.deepEqual((await collectRoutineReminders(database, now)).map(r => r.title), ["Kratko"]);
  await assert.rejects(apply({ action: "start", ...entryRef(first) }));
  await apply({ action: "start", ...entryRef(selected), startTime: "07:35" });
  assert.equal((await morning()).startedAt?.toISOString(), "2026-12-20T06:35:00.000Z");
  assert.equal((await collectRoutineReminders(database, now)).length, 0);

  for (const step of plan.steps.slice(0, 3)) {
    const e = await morning();
    const command = { action: "done", ...entryRef(e), stepId: step.id } as const;
    const twoDevices = await Promise.allSettled([apply(command), apply(command)]);
    assert.equal(twoDevices.filter(r => r.status === "fulfilled").length, 1);
  }
  assert.equal((await database.query("SELECT count FROM habit_logs")).rows[0].count, 1);
  assert.equal((await database.query("SELECT id FROM tasks WHERE status='done'")).rowCount, 1);
  assert.equal((await database.query("SELECT id FROM meals")).rowCount, 1);
  assert.equal((await database.query("SELECT id FROM meal_items")).rowCount, 1);

  const before = await morning();
  const steps = [...plan.steps.slice(0, 3), { ...plan.steps[3], title: "Samo danas", minutes: null }];
  await apply({ action: "today", ...entryRef(before), steps, purpose: "Odmor" });
  await apply({ action: "choose", day: first.day, id: first.id, revision: first.revision });
  assert.equal((await morning()).results.length, 0);
  await apply({ action: "choose", day: first.day, id: variant.id, revision: variant.revision });
  const resumed = await morning();
  assert.equal(resumed.startedAt?.toISOString(), "2026-12-20T06:35:00.000Z");
  assert.equal(resumed.plan.time, "08:00");
  assert.equal(pendingSteps(resumed)[0].title, "Samo danas");
  assert.equal(pendingSteps(resumed)[0].minutes, null);
  assert.equal(resumed.plan.purpose, "Odmor");
  assert.equal(resumed.results.length, 3);
  await apply({ action: "skip", ...entryRef(resumed), stepId: steps[3].id });
  const finished = await morning();
  await apply({ action: "undo", ...entryRef(finished), stepId: steps[2].id });
  await assert.rejects(apply({ action: "restart", ...entryRef(finished) }));
  const reopened = await morning();
  assert.deepEqual(pendingSteps(reopened), [steps[2]]);
  await apply({ action: "done", ...entryRef(reopened), stepId: steps[2].id });
  assert.equal((await database.query("SELECT id FROM meals")).rowCount, 1);
  const completed = await morning();
  await assert.rejects(apply({ action: "restart", ...entryRef(completed) }, tomorrow));
  await apply({ action: "restart", ...entryRef(completed) });
  const reset = await morning();
  assert.equal(reset.id, variant.id);
  assert.equal(reset.startedAt, null);
  assert.deepEqual(reset.results, []);
  assert.deepEqual(reset.plan.steps, steps);
  assert.equal((await loadHistory(1)).length, 0);
  await apply({ action: "start", ...entryRef(reset), startTime: "07:40" });
  for (const step of steps) await apply({ action: "done", ...entryRef(await morning()), stepId: step.id });
  assert.equal((await morning()).results.length, 4);
  assert.equal((await database.query("SELECT count FROM habit_logs")).rows[0].count, 1);
  assert.equal((await database.query("SELECT id FROM tasks WHERE status='done'")).rowCount, 1);
  assert.equal((await database.query("SELECT id FROM meals")).rowCount, 1);
  assert.equal((await database.query("SELECT id FROM meal_items")).rowCount, 1);
  assert.equal((await read(tomorrow)).entries[0].id, first.id);
  await assert.rejects(apply({ action: "skip", ...entryRef(resumed), stepId: steps[3].id }, tomorrow));
  await apply({ action: "activate", id: variant.id, revision: variant.revision });
  assert.equal((await read(tomorrow)).entries[0].id, variant.id);
  assert.equal((await read(tomorrow)).entries[0].results.length, 0);
  assert.equal((await read(tomorrow)).entries[0].plan.steps[3].title, "plain");
  assert.equal((await read(tomorrow)).entries[0].plan.steps[3].minutes, 5);
  assert.equal((await read(tomorrow)).entries[0].plan.purpose, plan.purpose);
  assert.equal((await read(tomorrow)).entries[1].period, "Veče");
  await apply({ action: "archive", id: variant.id, revision: variant.revision + 1 });
  assert.equal((await loadHistory(1))[0].startedAt?.toISOString(), "2026-12-20T06:40:00.000Z");
  assert.equal((await loadHistory(1))[0].plan.steps[3].title, "Samo danas");
  assert.equal((await loadHistory(1))[0].plan.purpose, "Odmor");
  assert.equal((await read()).entries.length, 1);
  await apply({ action: "restore", id: variant.id, revision: variant.revision + 2 });
  assert.equal((await read()).choices.length, 3);
  await apply({ action: "save", target: null, period: "Ponoć", plan: { ...plan, title: "Ponoćna", days: 1, time: "00:05" }, active: true });
  const late = new Date("2026-12-20T22:55:00Z");
  assert.deepEqual((await collectRoutineReminders(database, late)).map(r => r.title), ["Ponoćna"]);

  const binary = randomUUID();
  await database.query("INSERT INTO habits(id,title,start_date) VALUES($1,'Čitanje','2026-12-20')", [binary]);
  await database.query("UPDATE habits SET target_count=8 WHERE id=$1", [habit]);
  assert.deepEqual(await loadHabitOptions("2026-12-19", [binary]), []);
  assert.deepEqual(await loadHabitOptions(first.day, [habit]), [
    { id: habit, name: "Voda", kind: "count", targetCount: 8, unit: null },
  ]);
  const goal = { ...plan.steps[0], id: randomUUID(), habitMode: "target" as const };
  const check = { ...goal, id: randomUUID(), ref: binary, habitMode: undefined };
  const extra = { ...goal, id: randomUUID(), habitMode: "increment" as const };
  const again = { ...goal, id: randomUUID() };
  await apply({ action: "save", target: null, period: "Pauza", active: true,
    plan: { ...plan, steps: [check, goal, extra, again] } });
  const pause = async () => entryRef((await read()).entries.find(e => e.period === "Pauza")!);
  const countFor = async (id: string) => (await database.query(
    "SELECT count FROM habit_logs WHERE habit_id=$1 AND date='2026-12-20'", [id],
  )).rows[0]?.count;
  await apply({ action: "start", ...await pause() });
  await apply({ action: "skip", ...await pause(), stepId: check.id });
  assert.equal(await countFor(binary), undefined);
  await apply({ action: "undo", ...await pause(), stepId: check.id });
  await database.query("UPDATE habits SET archived_at=now() WHERE id=$1", [binary]);
  assert.deepEqual(await loadHabitOptions(first.day, [binary]), []);
  const original = await pause();
  await assert.rejects(apply({ action: "done", ...original, stepId: check.id }), /nije aktivna/);
  assert.deepEqual(await pause(), original);
  assert.equal(await countFor(binary), undefined);
  await database.query("UPDATE habits SET archived_at=NULL WHERE id=$1", [binary]);
  for (const status of ["paused", "completed"]) {
    await database.query("UPDATE habits SET status=$2, inactive_since=$3 WHERE id=$1", [binary, status, first.day]);
    assert.deepEqual(await loadHabitOptions(first.day, [binary]), []);
    await assert.rejects(apply({ action: "done", ...original, stepId: check.id }), /nije aktivna/);
    assert.deepEqual(await pause(), original);
    assert.equal(await countFor(binary), undefined);
  }
  await database.query("UPDATE habits SET status='active', inactive_since=NULL WHERE id=$1", [binary]);
  await apply({ action: "done", ...await pause(), stepId: check.id });
  assert.equal(await countFor(binary), 1);
  await apply({ action: "done", ...await pause(), stepId: goal.id });
  assert.equal(await countFor(habit), 8);
  await apply({ action: "done", ...await pause(), stepId: extra.id });
  assert.equal(await countFor(habit), 9);
  await apply({ action: "done", ...await pause(), stepId: again.id });
  assert.equal(await countFor(habit), 9);
  await apply({ action: "undo", ...await pause(), stepId: extra.id });
  await apply({ action: "done", ...await pause(), stepId: extra.id });
  assert.equal(await countFor(habit), 9);
  console.log("Routine database checks passed.");
} finally {
  await pool?.end();
  if (created) await admin.query(`DROP DATABASE "${name}"`);
  await admin.end();
}
