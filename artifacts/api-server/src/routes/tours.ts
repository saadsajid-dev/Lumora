import { Router, type IRouter } from "express";
import { eq, asc, count, and } from "drizzle-orm";
import { optionalAuth } from "../middleware/requireAuth";
import { db, toursTable, waypointsTable } from "@workspace/db";
import {
  CreateTourBody,
  GetTourByCodeParams,
  GetTourParams,
  UpdateTourParams,
  UpdateTourBody,
  AddWaypointParams,
  AddWaypointBody,
  UpdateWaypointParams,
  UpdateWaypointBody,
  DeleteWaypointParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

const POST_PUBLISH_EDIT_LIMIT = 1;

function generateCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

type MediaAttachmentEntry = { url: string; type: "photo" | "audio" | "video" };
type StoryBlockEntry = {
  id: string;
  type: "text" | "image" | "audio" | "video";
  text?: string;
  url?: string;
};

function synthesizeStoryBlocks(wp: {
  message: string;
  storyBlocks: unknown;
  mediaAttachments: unknown;
  mediaUrl: string | null;
  mediaType: string | null;
}): StoryBlockEntry[] {
  const stored = wp.storyBlocks as StoryBlockEntry[] | null;
  if (stored && stored.length > 0) return stored;

  const blocks: StoryBlockEntry[] = [];
  if (wp.message) {
    blocks.push({ id: "text-0", type: "text", text: wp.message });
  }
  const atts = (wp.mediaAttachments as MediaAttachmentEntry[] | null) ?? [];
  const effectiveAtts: MediaAttachmentEntry[] =
    atts.length > 0
      ? atts
      : wp.mediaUrl && wp.mediaType
      ? [{ url: wp.mediaUrl, type: wp.mediaType as "photo" | "audio" | "video" }]
      : [];
  for (const att of effectiveAtts) {
    const type = att.type === "photo" ? "image" : (att.type as "audio" | "video");
    blocks.push({ id: att.url, type, url: att.url });
  }
  return blocks;
}

async function getTourWithWaypoints(tourId: number) {
  const [tour] = await db
    .select()
    .from(toursTable)
    .where(eq(toursTable.id, tourId));
  if (!tour) return null;
  const waypoints = await db
    .select()
    .from(waypointsTable)
    .where(eq(waypointsTable.tourId, tourId))
    .orderBy(asc(waypointsTable.orderIndex));

  const enriched = waypoints.map((wp) => {
    const stored = wp.mediaAttachments as MediaAttachmentEntry[] | null;
    let mediaAttachments: MediaAttachmentEntry[];
    if (stored && stored.length > 0) {
      mediaAttachments = stored;
    } else if (wp.mediaUrl && wp.mediaType) {
      mediaAttachments = [{ url: wp.mediaUrl, type: wp.mediaType as "photo" | "audio" | "video" }];
    } else {
      mediaAttachments = [];
    }
    const storyBlocks = synthesizeStoryBlocks(wp);
    return { ...wp, mediaAttachments, storyBlocks };
  });

  return { ...tour, waypoints: enriched };
}

// ─── Tours ────────────────────────────────────────────────────────────────────

router.post("/tours", optionalAuth, async (req, res): Promise<void> => {
  const parsed = CreateTourBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  let code = generateCode();
  let attempts = 0;
  while (attempts < 10) {
    const existing = await db
      .select()
      .from(toursTable)
      .where(eq(toursTable.code, code));
    if (existing.length === 0) break;
    code = generateCode();
    attempts++;
  }

  const [tour] = await db
    .insert(toursTable)
    .values({ ...parsed.data, code, creatorUserId: req.user?.id ?? null })
    .returning();

  res.status(201).json({ ...tour, waypoints: [] });
});

router.get("/tours/by-code/:code", async (req, res): Promise<void> => {
  const params = GetTourByCodeParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [tour] = await db
    .select()
    .from(toursTable)
    .where(
      and(
        eq(toursTable.code, params.data.code.toUpperCase()),
        eq(toursTable.isPublished, true),
      ),
    );

  if (!tour) {
    res.status(404).json({ error: "Tour not found" });
    return;
  }

  const result = await getTourWithWaypoints(tour.id);
  res.json(result);
});

router.get("/tours/:id", async (req, res): Promise<void> => {
  const params = GetTourParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const result = await getTourWithWaypoints(params.data.id);
  if (!result) {
    res.status(404).json({ error: "Tour not found" });
    return;
  }

  res.json(result);
});

router.patch("/tours/:id", async (req, res): Promise<void> => {
  const params = UpdateTourParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const body = UpdateTourBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const { title, creatorName, soundtrackUrl, soundtrackStartMs, soundtrackEndMs } = body.data;
  if (!title && !creatorName && soundtrackUrl === undefined && soundtrackStartMs === undefined && soundtrackEndMs === undefined) {
    res.status(400).json({ error: "At least one field must be provided" });
    return;
  }

  const [tour] = await db
    .select()
    .from(toursTable)
    .where(eq(toursTable.id, params.data.id));

  if (!tour) {
    res.status(404).json({ error: "Tour not found" });
    return;
  }

  if (tour.isLocked) {
    res.status(423).json({
      error: "This memory has already been experienced and can no longer be changed.",
    });
    return;
  }

  if (tour.isPublished && tour.editCount >= POST_PUBLISH_EDIT_LIMIT) {
    res.status(423).json({ error: "Edit limit reached for this memory." });
    return;
  }

  const updates: Partial<{ title: string; creatorName: string; soundtrackUrl: string | null; soundtrackStartMs: number | null; soundtrackEndMs: number | null }> = {};
  if (title) updates.title = title;
  if (creatorName) updates.creatorName = creatorName;
  if (soundtrackUrl !== undefined) updates.soundtrackUrl = soundtrackUrl;
  if (soundtrackStartMs !== undefined) updates.soundtrackStartMs = soundtrackStartMs;
  if (soundtrackEndMs !== undefined) updates.soundtrackEndMs = soundtrackEndMs;

  await db.update(toursTable).set(updates).where(eq(toursTable.id, params.data.id));

  const result = await getTourWithWaypoints(params.data.id);
  res.json(result);
});

// ─── Delete draft ─────────────────────────────────────────────────────────────

router.delete("/tours/:id", optionalAuth, async (req, res): Promise<void> => {
  const params = GetTourParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [tour] = await db
    .select()
    .from(toursTable)
    .where(eq(toursTable.id, params.data.id));

  if (!tour) {
    res.status(404).json({ error: "Tour not found" });
    return;
  }

  if (tour.isPublished || tour.isLocked) {
    res.status(409).json({ error: "Only unpublished drafts can be permanently deleted." });
    return;
  }

  await db.delete(toursTable).where(eq(toursTable.id, params.data.id));
  res.sendStatus(204);
});

// ─── Withdraw ─────────────────────────────────────────────────────────────────

router.post("/tours/:id/withdraw", optionalAuth, async (req, res): Promise<void> => {
  const params = GetTourParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [tour] = await db
    .select()
    .from(toursTable)
    .where(eq(toursTable.id, params.data.id));

  if (!tour) {
    res.status(404).json({ error: "Tour not found" });
    return;
  }

  if (tour.isLocked) {
    res.status(409).json({ error: "This journey has already begun and cannot be withdrawn." });
    return;
  }

  await db.delete(toursTable).where(eq(toursTable.id, params.data.id));
  res.sendStatus(204);
});

// ─── Publish ──────────────────────────────────────────────────────────────────

router.post("/tours/:id/publish", async (req, res): Promise<void> => {
  const params = GetTourParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [tour] = await db
    .select()
    .from(toursTable)
    .where(eq(toursTable.id, params.data.id));

  if (!tour) {
    res.status(404).json({ error: "Tour not found" });
    return;
  }

  if (!tour.isPublished) {
    await db
      .update(toursTable)
      .set({ isPublished: true, editCount: 0 })
      .where(eq(toursTable.id, params.data.id));
  }

  const result = await getTourWithWaypoints(params.data.id);
  res.json(result);
});

// ─── Lock / edit-count ────────────────────────────────────────────────────────

router.post("/tours/:id/lock", async (req, res): Promise<void> => {
  const params = GetTourParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [tour] = await db
    .select()
    .from(toursTable)
    .where(eq(toursTable.id, params.data.id));

  if (!tour) {
    res.status(404).json({ error: "Tour not found" });
    return;
  }

  if (!tour.isLocked) {
    await db
      .update(toursTable)
      .set({ isLocked: true })
      .where(eq(toursTable.id, params.data.id));
  }

  const result = await getTourWithWaypoints(params.data.id);
  res.json(result);
});

router.post("/tours/:id/increment-edit", async (req, res): Promise<void> => {
  const params = GetTourParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [tour] = await db
    .select()
    .from(toursTable)
    .where(eq(toursTable.id, params.data.id));

  if (!tour) {
    res.status(404).json({ error: "Tour not found" });
    return;
  }

  if (tour.isLocked) {
    res.status(423).json({
      error: "This memory has already been experienced and can no longer be changed.",
    });
    return;
  }

  // Post-publish: exactly 1 edit allowed (editCount was reset to 0 at publish time)
  const postPublishLimit = 1;
  if (tour.isPublished && tour.editCount >= postPublishLimit) {
    res.status(423).json({
      error: "This memory has reached its edit limit and can no longer be changed.",
    });
    return;
  }

  await db
    .update(toursTable)
    .set({ editCount: tour.editCount + 1 })
    .where(eq(toursTable.id, params.data.id));

  const result = await getTourWithWaypoints(params.data.id);
  res.json(result);
});

// ─── Waypoints ────────────────────────────────────────────────────────────────

router.post("/tours/:id/waypoints", async (req, res): Promise<void> => {
  const params = AddWaypointParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = AddWaypointBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [tour] = await db
    .select()
    .from(toursTable)
    .where(eq(toursTable.id, params.data.id));
  if (!tour) {
    res.status(404).json({ error: "Tour not found" });
    return;
  }
  if (tour.isLocked) {
    res.status(423).json({
      error: "This memory has already been experienced and can no longer be changed.",
    });
    return;
  }
  if (tour.isPublished && tour.editCount >= POST_PUBLISH_EDIT_LIMIT) {
    res.status(423).json({
      error: "This memory has reached its edit limit and can no longer be changed.",
    });
    return;
  }

  // Auto-assign orderIndex server-side to prevent client-side race conditions
  const [countResult] = await db
    .select({ count: count() })
    .from(waypointsTable)
    .where(eq(waypointsTable.tourId, params.data.id));
  const nextOrderIndex = (countResult?.count ?? 0) + 1;

  const [waypoint] = await db
    .insert(waypointsTable)
    .values({
      ...parsed.data,
      orderIndex: nextOrderIndex,
      message: parsed.data.message ?? "",
      tourId: params.data.id,
    })
    .returning();

  const storyBlocks = synthesizeStoryBlocks(waypoint);
  res.status(201).json({ ...waypoint, storyBlocks });
});

router.patch("/tours/:id/waypoints/:waypointId", async (req, res): Promise<void> => {
  const params = UpdateWaypointParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateWaypointBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [tour] = await db
    .select()
    .from(toursTable)
    .where(eq(toursTable.id, params.data.id));
  if (!tour) {
    res.status(404).json({ error: "Tour not found" });
    return;
  }
  if (tour.isLocked) {
    res.status(423).json({
      error: "This memory has already been experienced and can no longer be changed.",
    });
    return;
  }
  if (tour.isPublished && tour.editCount >= POST_PUBLISH_EDIT_LIMIT) {
    res.status(423).json({
      error: "This memory has reached its edit limit and can no longer be changed.",
    });
    return;
  }

  const [waypoint] = await db
    .update(waypointsTable)
    .set(parsed.data)
    .where(eq(waypointsTable.id, params.data.waypointId))
    .returning();

  if (!waypoint) {
    res.status(404).json({ error: "Waypoint not found" });
    return;
  }

  res.json(waypoint);
});

router.delete("/tours/:id/waypoints/:waypointId", async (req, res): Promise<void> => {
  const params = DeleteWaypointParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [tour] = await db
    .select()
    .from(toursTable)
    .where(eq(toursTable.id, params.data.id));
  if (!tour) {
    res.status(404).json({ error: "Tour not found" });
    return;
  }
  if (tour.isLocked) {
    res.status(423).json({
      error: "This memory has already been experienced and can no longer be changed.",
    });
    return;
  }
  if (tour.isPublished && tour.editCount >= POST_PUBLISH_EDIT_LIMIT) {
    res.status(423).json({
      error: "This memory has reached its edit limit and can no longer be changed.",
    });
    return;
  }

  await db
    .delete(waypointsTable)
    .where(eq(waypointsTable.id, params.data.waypointId));

  res.sendStatus(204);
});

export default router;
