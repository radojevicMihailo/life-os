import { sql } from "drizzle-orm";
import { boolean, date, integer, jsonb, pgTable, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { RoutinePlan, RoutineRunPlan, StepResult } from "@/lib/routines/model";

export const routine = pgTable("routines", {
  id: uuid("id").defaultRandom().primaryKey(),
  period: text("period").notNull(),
  plan: jsonb("plan").$type<RoutinePlan>().notNull(),
  active: boolean("active").default(false).notNull(),
  archived: boolean("archived").default(false).notNull(),
  revision: integer("revision").default(1).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [uniqueIndex("routines_active_period").on(t.period).where(sql`${t.active}`)]);

export const routineRun = pgTable("routine_runs", {
  id: uuid("id").defaultRandom().primaryKey(),
  day: date("day").notNull(),
  period: text("period").notNull(),
  routineId: uuid("routine_id").notNull().references(() => routine.id),
  plan: jsonb("plan").$type<RoutineRunPlan>().notNull(),
  selected: boolean("selected").default(true).notNull(),
  custom: boolean("custom").default(false).notNull(),
  results: jsonb("results").$type<StepResult[]>().default([]).notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  revision: integer("revision").default(1).notNull(),
}, (t) => [
  unique().on(t.day, t.period, t.routineId),
  uniqueIndex("routine_runs_selected_period").on(t.day, t.period).where(sql`${t.selected}`),
]);

export type Routine = typeof routine.$inferSelect;
export type RoutineRun = typeof routineRun.$inferSelect;
