import { pgTable, serial, integer, timestamp, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";
import { toursTable } from "./tours";

export const receivedToursTable = pgTable("received_tours", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  tourId: integer("tour_id")
    .notNull()
    .references(() => toursTable.id, { onDelete: "cascade" }),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  startedAt: timestamp("started_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  isCompleted: boolean("is_completed").notNull().default(false),
  /** Receiver has removed this journey from their library view (soft hide). */
  hiddenFromReceiverLibrary: boolean("hidden_from_receiver_library").notNull().default(false),
});

export const insertReceivedTourSchema = createInsertSchema(receivedToursTable).omit({
  id: true,
  receivedAt: true,
});
export type InsertReceivedTour = z.infer<typeof insertReceivedTourSchema>;
export type ReceivedTour = typeof receivedToursTable.$inferSelect;
