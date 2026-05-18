import { pgTable, text, serial, timestamp, integer, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const toursTable = pgTable("tours", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  title: text("title").notNull(),
  creatorName: text("creator_name").notNull(),
  /** Nullable — allows anonymous (legacy) tours without a logged-in creator. */
  creatorUserId: integer("creator_user_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  editCount: integer("edit_count").notNull().default(0),
  isLocked: boolean("is_locked").notNull().default(false),
  isPublished: boolean("is_published").notNull().default(false),
  soundtrackUrl: text("soundtrack_url"),
  /** Clip start position in milliseconds (for custom-uploaded tracks). */
  soundtrackStartMs: integer("soundtrack_start_ms"),
  /** Clip end position in milliseconds (for custom-uploaded tracks). */
  soundtrackEndMs: integer("soundtrack_end_ms"),
  /** Creator has removed this tour from their library view (soft hide). Tour content is preserved for receivers. */
  hiddenFromCreatorLibrary: boolean("hidden_from_creator_library").notNull().default(false),
});

export const insertTourSchema = createInsertSchema(toursTable).omit({
  id: true,
  createdAt: true,
  editCount: true,
  isLocked: true,
  isPublished: true,
});
export type InsertTour = z.infer<typeof insertTourSchema>;
export type Tour = typeof toursTable.$inferSelect;
