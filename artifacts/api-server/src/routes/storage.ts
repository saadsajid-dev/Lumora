import { Router, type IRouter, type Request, type Response } from "express";
import {
  RequestUploadUrlBody,
  RequestUploadUrlResponse,
} from "@workspace/api-zod";
import { ObjectStorageService, ObjectNotFoundError } from "../lib/objectStorage";

const router: IRouter = Router();
const objectStorageService = new ObjectStorageService();

/**
 * Normalize MIME types for iOS AVFoundation compatibility.
 *
 * iOS AVFoundation is strict about MIME types:
 * - audio/m4a and audio/x-m4a are NOT registered IANA types → use audio/mp4
 * - audio/caf (Core Audio Format, iOS recorder output) → use audio/mp4
 * - video/x-mp4 → use video/mp4
 */
function normalizeMimeType(raw: string): string {
  const lower = (raw || "").toLowerCase().trim();
  if (lower === "audio/m4a" || lower === "audio/x-m4a" || lower === "audio/caf") {
    return "audio/mp4";
  }
  if (lower === "video/x-mp4") return "video/mp4";
  if (!lower) return "application/octet-stream";
  return raw;
}

/**
 * Parse an HTTP Range header into start/end byte offsets.
 * Returns null if the header is absent, malformed, or out of bounds.
 */
function parseRange(
  rangeHeader: string | undefined,
  totalSize: number,
): { start: number; end: number } | null {
  if (!rangeHeader || totalSize <= 0) return null;
  const match = rangeHeader.match(/^bytes=(\d+)-(\d*)$/);
  if (!match) return null;
  const start = parseInt(match[1], 10);
  const end = match[2] ? parseInt(match[2], 10) : totalSize - 1;
  if (isNaN(start) || isNaN(end) || start > end || start >= totalSize) return null;
  return { start, end: Math.min(end, totalSize - 1) };
}

/**
 * POST /storage/uploads/request-url
 *
 * Request a presigned URL for file upload.
 * The client sends JSON metadata (name, size, contentType) — NOT the file.
 * Then uploads the file directly to the returned presigned URL.
 */
router.post("/storage/uploads/request-url", async (req: Request, res: Response) => {
  req.log.info(
    { body: req.body, origin: req.headers.origin, userAgent: req.headers["user-agent"] },
    "request-url: received",
  );
  const parsed = RequestUploadUrlBody.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn({ issues: parsed.error.issues }, "request-url: validation failed");
    res.status(400).json({ error: "Missing or invalid required fields" });
    return;
  }

  try {
    const { name, size, contentType } = parsed.data;
    req.log.info({ name, size, contentType }, "request-url: generating signed URL");

    const uploadURL = await objectStorageService.getObjectEntityUploadURL();
    const objectPath = objectStorageService.normalizeObjectEntityPath(uploadURL);

    req.log.info({ uploadURL, objectPath }, "request-url: returning upload URL");
    res.json(
      RequestUploadUrlResponse.parse({
        uploadURL,
        objectPath,
        metadata: { name, size, contentType },
      }),
    );
  } catch (error) {
    req.log.error({ err: error }, "Error generating upload URL");
    res.status(500).json({ error: "Failed to generate upload URL" });
  }
});

/**
 * HEAD /storage/objects/*
 *
 * iOS AVFoundation sends HEAD requests before playback to inspect
 * Content-Type, Content-Length, and Accept-Ranges. Must respond correctly.
 */
router.head("/storage/objects/*path", async (req: Request, res: Response) => {
  try {
    const raw = req.params.path;
    const wildcardPath = Array.isArray(raw) ? raw.join("/") : raw;
    const objectPath = `/objects/${wildcardPath}`;

    const objectFile = await objectStorageService.getObjectEntityFile(objectPath);
    const [metadata] = await objectFile.getMetadata();

    const contentType = normalizeMimeType((metadata.contentType as string) || "");
    const totalSize = metadata.size ? Number(metadata.size) : 0;

    req.log.info(
      { objectPath, contentType, totalSize },
      "serve-object HEAD: metadata",
    );

    res.setHeader("Content-Type", contentType);
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Cache-Control", "private, max-age=3600");
    if (totalSize > 0) {
      res.setHeader("Content-Length", String(totalSize));
    }
    res.status(200).end();
  } catch (error) {
    if (error instanceof ObjectNotFoundError) {
      res.status(404).end();
      return;
    }
    req.log.error({ err: error }, "serve-object HEAD: error");
    res.status(500).end();
  }
});

/**
 * GET /storage/objects/*
 *
 * Serve object entities from PRIVATE_OBJECT_DIR with full byte-range support.
 *
 * iOS AVFoundation (AVPlayer) requires:
 *   1. Accept-Ranges: bytes  — present on ALL responses
 *   2. Content-Length        — the exact file size in bytes
 *   3. Range request support — respond with 206 Partial Content when the
 *      client sends "Range: bytes=N-M"
 *
 * Without these, iOS throws AVError.serverIncorrectlyConfigured (-11850).
 */
router.get("/storage/objects/*path", async (req: Request, res: Response) => {
  try {
    const raw = req.params.path;
    const wildcardPath = Array.isArray(raw) ? raw.join("/") : raw;
    const objectPath = `/objects/${wildcardPath}`;

    req.log.info(
      { objectPath, range: req.headers.range, userAgent: req.headers["user-agent"] },
      "serve-object GET: request",
    );

    const objectFile = await objectStorageService.getObjectEntityFile(objectPath);
    const [metadata] = await objectFile.getMetadata();

    const rawContentType = (metadata.contentType as string) || "";
    const contentType = normalizeMimeType(rawContentType);
    const totalSize = metadata.size ? Number(metadata.size) : 0;

    req.log.info(
      { objectPath, rawContentType, contentType, totalSize },
      "serve-object GET: metadata",
    );

    const range = parseRange(req.headers.range, totalSize);

    if (range) {
      // ── Partial Content (206) ──────────────────────────────────────────────
      const { start, end } = range;
      const chunkSize = end - start + 1;

      req.log.info(
        { start, end, chunkSize, totalSize },
        "serve-object GET: serving range (206)",
      );

      const nodeStream = objectFile.createReadStream({ start, end });

      res.status(206);
      res.setHeader("Content-Type", contentType);
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Content-Range", `bytes ${start}-${end}/${totalSize}`);
      res.setHeader("Content-Length", String(chunkSize));
      res.setHeader("Cache-Control", "private, max-age=3600");

      nodeStream.on("error", (err) => {
        req.log.error({ err }, "serve-object GET: stream error (range)");
        if (!res.headersSent) res.status(500).end();
      });
      nodeStream.pipe(res);
    } else {
      // ── Full Content (200) ─────────────────────────────────────────────────
      req.log.info({ totalSize }, "serve-object GET: serving full content (200)");

      const nodeStream = objectFile.createReadStream();

      res.status(200);
      res.setHeader("Content-Type", contentType);
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Cache-Control", "private, max-age=3600");
      if (totalSize > 0) {
        res.setHeader("Content-Length", String(totalSize));
      }

      nodeStream.on("error", (err) => {
        req.log.error({ err }, "serve-object GET: stream error (full)");
        if (!res.headersSent) res.status(500).end();
      });
      nodeStream.pipe(res);
    }
  } catch (error) {
    if (error instanceof ObjectNotFoundError) {
      req.log.warn({ err: error }, "serve-object GET: not found");
      res.status(404).json({ error: "Object not found" });
      return;
    }
    req.log.error({ err: error }, "serve-object GET: error");
    res.status(500).json({ error: "Failed to serve object" });
  }
});

/**
 * GET /storage/public-objects/*
 *
 * Serve public assets from PUBLIC_OBJECT_SEARCH_PATHS with byte-range support.
 * These are unconditionally public — no authentication or ACL checks.
 */
router.head("/storage/public-objects/*filePath", async (req: Request, res: Response) => {
  try {
    const raw = req.params.filePath;
    const filePath = Array.isArray(raw) ? raw.join("/") : raw;
    const file = await objectStorageService.searchPublicObject(filePath);
    if (!file) {
      res.status(404).end();
      return;
    }
    const [metadata] = await file.getMetadata();
    const contentType = normalizeMimeType((metadata.contentType as string) || "");
    const totalSize = metadata.size ? Number(metadata.size) : 0;

    res.setHeader("Content-Type", contentType);
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Cache-Control", "public, max-age=3600");
    if (totalSize > 0) res.setHeader("Content-Length", String(totalSize));
    res.status(200).end();
  } catch (error) {
    req.log.error({ err: error }, "serve-public-object HEAD: error");
    res.status(500).end();
  }
});

router.get("/storage/public-objects/*filePath", async (req: Request, res: Response) => {
  try {
    const raw = req.params.filePath;
    const filePath = Array.isArray(raw) ? raw.join("/") : raw;
    const file = await objectStorageService.searchPublicObject(filePath);
    if (!file) {
      res.status(404).json({ error: "File not found" });
      return;
    }

    const [metadata] = await file.getMetadata();
    const rawContentType = (metadata.contentType as string) || "";
    const contentType = normalizeMimeType(rawContentType);
    const totalSize = metadata.size ? Number(metadata.size) : 0;

    req.log.info(
      { filePath, contentType, totalSize, range: req.headers.range },
      "serve-public-object GET: request",
    );

    const range = parseRange(req.headers.range, totalSize);

    if (range) {
      const { start, end } = range;
      const chunkSize = end - start + 1;
      const nodeStream = file.createReadStream({ start, end });

      res.status(206);
      res.setHeader("Content-Type", contentType);
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Content-Range", `bytes ${start}-${end}/${totalSize}`);
      res.setHeader("Content-Length", String(chunkSize));
      res.setHeader("Cache-Control", "public, max-age=3600");

      nodeStream.on("error", (err) => {
        req.log.error({ err }, "serve-public-object GET: stream error (range)");
        if (!res.headersSent) res.status(500).end();
      });
      nodeStream.pipe(res);
    } else {
      const nodeStream = file.createReadStream();

      res.status(200);
      res.setHeader("Content-Type", contentType);
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Cache-Control", "public, max-age=3600");
      if (totalSize > 0) res.setHeader("Content-Length", String(totalSize));

      nodeStream.on("error", (err) => {
        req.log.error({ err }, "serve-public-object GET: stream error (full)");
        if (!res.headersSent) res.status(500).end();
      });
      nodeStream.pipe(res);
    }
  } catch (error) {
    req.log.error({ err: error }, "serve-public-object GET: error");
    res.status(500).json({ error: "Failed to serve public object" });
  }
});

export default router;
