import { pgTable, text, serial, integer, timestamp, doublePrecision, json } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { toursTable } from "./tours";

export const waypointsTable = pgTable("waypoints", {
  id: serial("id").primaryKey(),
  tourId: integer("tour_id")
    .notNull()
    .references(() => toursTable.id, { onDelete: "cascade" }),
  orderIndex: integer("order_index").notNull(),
  title: text("title").notNull(),
  message: text("message").notNull(),
  latitude: doublePrecision("latitude").notNull(),
  longitude: doublePrecision("longitude").notNull(),
  mediaUrl: text("media_url"),
  mediaType: text("media_type"),
  mediaAttachments: json("media_attachments").$type<Array<{ url: string; type: "photo" | "audio" | "video" }>>(),
  storyBlocks: json("story_blocks").$type<Array<{
    id: string;
    type: "text" | "image" | "audio" | "video";
    text?: string;
    url?: string;
  }>>(),
  /** Optional real-world place name (e.g. "Sydney Opera House") shown subtly below the emotional stop title. */
  locationRef: text("location_ref"),
  /** Optional freeform date this memory happened (e.g. "May 15, 2001" or "Thanksgiving 1987"). Not a strict calendar date since creators may only recall an approximate time. */
  memoryDate: text("memory_date"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertWaypointSchema = createInsertSchema(waypointsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertWaypoint = z.infer<typeof insertWaypointSchema>;
export type Waypoint = typeof waypointsTable.$inferSelect;
