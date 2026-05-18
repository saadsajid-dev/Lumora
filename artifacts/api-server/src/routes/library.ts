/**
 * Memory library routes — user's created and received memories.
 */
import { Router, type IRouter, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { toursTable, waypointsTable, receivedToursTable } from "@workspace/db";
import { eq, and, count, desc, inArray, ne } from "drizzle-orm";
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
    .where(and(eq(toursTable.creatorUserId, userId), ne(toursTable.hiddenFromCreatorLibrary, true)))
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
      startedAt: receivedToursTable.startedAt,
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
    .where(and(eq(receivedToursTable.userId, userId), ne(receivedToursTable.hiddenFromReceiverLibrary, true)))
    .orderBy(desc(receivedToursTable.receivedAt));

  const result = rows.map((r) => ({
    id: r.id,
    tourId: r.tourId,
    receivedAt: r.receivedAt.toISOString(),
    startedAt: r.startedAt?.toISOString() ?? null,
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

// ── DELETE /library/created/:tourId ──────────────────────────────────────
// Soft-hides a begun/sealed tour from the creator's library. Tour content
// remains intact so receivers can still replay it.
router.delete("/library/created/:tourId", requireAuth, async (req: Request, res: Response) => {
  const userId = req.user!.id;
  const tourId = Number(req.params.tourId);
  if (isNaN(tourId)) { res.status(400).json({ error: "Invalid tour ID" }); return; }

  const [tour] = await db
    .select()
    .from(toursTable)
    .where(eq(toursTable.id, tourId));

  if (!tour) { res.status(404).json({ error: "Tour not found" }); return; }
  if (tour.creatorUserId !== userId) { res.status(403).json({ error: "Not authorised" }); return; }

  await db
    .update(toursTable)
    .set({ hiddenFromCreatorLibrary: true })
    .where(eq(toursTable.id, tourId));

  res.sendStatus(204);
});

// ── DELETE /library/received/:receivedTourId ──────────────────────────────
// Soft-hides a received journey from the receiver's library. The source
// tour and the creator's library are unaffected.
router.delete("/library/received/:receivedTourId", requireAuth, async (req: Request, res: Response) => {
  const userId = req.user!.id;
  const receivedTourId = Number(req.params.receivedTourId);
  if (isNaN(receivedTourId)) { res.status(400).json({ error: "Invalid ID" }); return; }

  const [record] = await db
    .select()
    .from(receivedToursTable)
    .where(eq(receivedToursTable.id, receivedTourId));

  if (!record) { res.status(404).json({ error: "Journey not found" }); return; }
  if (record.userId !== userId) { res.status(403).json({ error: "Not authorised" }); return; }

  await db
    .update(receivedToursTable)
    .set({ hiddenFromReceiverLibrary: true })
    .where(eq(receivedToursTable.id, receivedTourId));

  res.sendStatus(204);
});

// ── POST /library/received/:tourId ────────────────────────────────────────
// Records that this user has started/completed a tour. Idempotent.
router.post("/library/received/:tourId", requireAuth, async (req: Request, res: Response) => {
  const userId = req.user!.id;
  const tourId = Number(req.params.tourId);
  const isCompleted = Boolean(req.body?.isCompleted);
  const isStarted = Boolean(req.body?.isStarted);

  if (isNaN(tourId)) {
    res.status(400).json({ error: "Invalid tour ID" });
    return;
  }

  const fmt = (r: typeof receivedToursTable.$inferSelect) => ({
    ...r,
    receivedAt: r.receivedAt.toISOString(),
    startedAt: r.startedAt?.toISOString() ?? null,
    completedAt: r.completedAt?.toISOString() ?? null,
  });

  // Upsert: update existing record or insert new one
  const existing = await db
    .select()
    .from(receivedToursTable)
    .where(and(eq(receivedToursTable.userId, userId), eq(receivedToursTable.tourId, tourId)));

  if (existing.length > 0) {
    const [updated] = await db
      .update(receivedToursTable)
      .set({
        startedAt: isStarted && !existing[0].startedAt ? new Date() : existing[0].startedAt,
        isCompleted: isCompleted || existing[0].isCompleted,
        completedAt: isCompleted && !existing[0].completedAt ? new Date() : existing[0].completedAt,
      })
      .where(eq(receivedToursTable.id, existing[0].id))
      .returning();
    res.json(fmt(updated));
  } else {
    const [inserted] = await db
      .insert(receivedToursTable)
      .values({
        userId,
        tourId,
        startedAt: isStarted ? new Date() : null,
        isCompleted,
        completedAt: isCompleted ? new Date() : null,
      })
      .returning();
    res.status(201).json(fmt(inserted));
  }
});

export default router;
