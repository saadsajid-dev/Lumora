/**
 * Memory library routes — user's created and received memories.
 */
import { Router, type IRouter, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { toursTable, waypointsTable, receivedToursTable } from "@workspace/db";
import { eq, and, count, desc, inArray } from "drizzle-orm";
import { requireAuth } from "../middleware/requireAuth";

const router: IRouter = Router();

// ── GET /library/created ──────────────────────────────────────────────────
// Returns all tours this user created, enriched with waypoint count.
router.get("/library/created", requireAuth, async (req: Request, res: Response) => {
  const userId = req.user!.id;

  // Fetch tours with waypoint counts using a subquery approach
  const tours = await db
    .select({
      id: toursTable.id,
      code: toursTable.code,
      title: toursTable.title,
      creatorName: toursTable.creatorName,
      soundtrackUrl: toursTable.soundtrackUrl,
      createdAt: toursTable.createdAt,
      editCount: toursTable.editCount,
      isLocked: toursTable.isLocked,
      isPublished: toursTable.isPublished,
    })
    .from(toursTable)
    .where(eq(toursTable.creatorUserId, userId))
    .orderBy(desc(toursTable.createdAt));

  // Fetch waypoint counts for these tours
  const tourIds = tours.map((t) => t.id);
  const waypointCounts: Record<number, number> = {};

  if (tourIds.length > 0) {
    const counts = await db
      .select({ tourId: waypointsTable.tourId, count: count() })
      .from(waypointsTable)
      .where(
        tourIds.length === 1
          ? eq(waypointsTable.tourId, tourIds[0])
          : inArray(waypointsTable.tourId, tourIds)
      )
      .groupBy(waypointsTable.tourId);

    for (const row of counts) {
      waypointCounts[row.tourId] = Number(row.count);
    }
  }

  const result = tours.map((t) => ({
    ...t,
    createdAt: t.createdAt.toISOString(),
    waypointCount: waypointCounts[t.id] ?? 0,
  }));

  res.json(result);
});

// ── GET /library/received ─────────────────────────────────────────────────
// Returns all journeys this user has received/experienced.
router.get("/library/received", requireAuth, async (req: Request, res: Response) => {
  const userId = req.user!.id;

  const rows = await db
    .select({
      id: receivedToursTable.id,
      tourId: receivedToursTable.tourId,
      receivedAt: receivedToursTable.receivedAt,
      completedAt: receivedToursTable.completedAt,
      isCompleted: receivedToursTable.isCompleted,
      tourTitle: toursTable.title,
      tourCreatorName: toursTable.creatorName,
      tourSoundtrackUrl: toursTable.soundtrackUrl,
      tourCode: toursTable.code,
      tourCreatedAt: toursTable.createdAt,
    })
    .from(receivedToursTable)
    .innerJoin(toursTable, eq(receivedToursTable.tourId, toursTable.id))
    .where(eq(receivedToursTable.userId, userId))
    .orderBy(desc(receivedToursTable.receivedAt));

  const result = rows.map((r) => ({
    id: r.id,
    tourId: r.tourId,
    receivedAt: r.receivedAt.toISOString(),
    completedAt: r.completedAt?.toISOString() ?? null,
    isCompleted: r.isCompleted,
    tour: {
      id: r.tourId,
      code: r.tourCode,
      title: r.tourTitle,
      creatorName: r.tourCreatorName,
      soundtrackUrl: r.tourSoundtrackUrl ?? null,
      createdAt: r.tourCreatedAt.toISOString(),
    },
  }));

  res.json(result);
});

// ── POST /library/received/:tourId ────────────────────────────────────────
// Records that this user has started/completed a tour. Idempotent.
router.post("/library/received/:tourId", requireAuth, async (req: Request, res: Response) => {
  const userId = req.user!.id;
  const tourId = Number(req.params.tourId);
  const isCompleted = Boolean(req.body?.isCompleted);

  if (isNaN(tourId)) {
    res.status(400).json({ error: "Invalid tour ID" });
    return;
  }

  // Upsert: update existing record or insert new one
  const existing = await db
    .select()
    .from(receivedToursTable)
    .where(and(eq(receivedToursTable.userId, userId), eq(receivedToursTable.tourId, tourId)));

  if (existing.length > 0) {
    const [updated] = await db
      .update(receivedToursTable)
      .set({
        isCompleted: isCompleted || existing[0].isCompleted,
        completedAt: isCompleted && !existing[0].completedAt ? new Date() : existing[0].completedAt,
      })
      .where(eq(receivedToursTable.id, existing[0].id))
      .returning();
    res.json({ ...updated, receivedAt: updated.receivedAt.toISOString(), completedAt: updated.completedAt?.toISOString() ?? null });
  } else {
    const [inserted] = await db
      .insert(receivedToursTable)
      .values({
        userId,
        tourId,
        isCompleted,
        completedAt: isCompleted ? new Date() : null,
      })
      .returning();
    res.status(201).json({ ...inserted, receivedAt: inserted.receivedAt.toISOString(), completedAt: inserted.completedAt?.toISOString() ?? null });
  }
});

export default router;
