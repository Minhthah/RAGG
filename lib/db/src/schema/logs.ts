import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const logsTable = pgTable("logs", {
  id: serial("id").primaryKey(),
  level: text("level").notNull(),
  message: text("message").notNull(),
  source: text("source"),
  actor: text("actor"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type LogEntryRow = typeof logsTable.$inferSelect;
export type InsertLog = typeof logsTable.$inferInsert;
