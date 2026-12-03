import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const podcastLists = pgTable("podcast_lists", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const podcastLinks = pgTable("podcast_links", {
  id: uuid("id").primaryKey().defaultRandom(),
  listId: uuid("list_id").notNull().references(() => podcastLists.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  url: text("url").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("podcast_links_list_id_idx").on(table.listId)]);
