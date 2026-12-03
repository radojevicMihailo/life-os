import { sql } from "drizzle-orm";
import { boolean, check, date, integer, pgTable, primaryKey, text } from "drizzle-orm/pg-core";

export const goalMethodEntry = pgTable("goal_method_entries", {
  year: integer("year").notNull(),
  slot: integer("slot").notNull(),
  title: text("title").notNull(),
  plannedDate: date("planned_date"),
  completed: boolean("completed").notNull().default(false),
}, (t) => [
  primaryKey({ columns: [t.year, t.slot] }),
  check("goal_method_year_check", sql`${t.year} BETWEEN 1000 AND 9999`),
  check("goal_method_slot_check", sql`${t.slot} BETWEEN 0 AND 10`),
  check("goal_method_title_check", sql`char_length(btrim(${t.title})) BETWEEN 1 AND 500`),
  check("goal_method_date_check", sql`
    ${t.plannedDate} IS NULL OR (${t.slot} < 7 AND extract(year from ${t.plannedDate}) = ${t.year})
  `),
]);

export type GoalMethodEntry = typeof goalMethodEntry.$inferSelect;
