import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { Readable } from "stream";
import { randomUUID } from "crypto";

/**
 * Object storage backed by Cloudflare R2 (S3-compatible).
 *
 * Path convention is preserved from the previous implementation: a "full
 * path" looks like "/bucketName/rest/of/key". In this R2 setup there is
 * a single physical bucket (R2_BUCKET_NAME) — PRIVATE_OBJECT_DIR and
 * PUBLIC_OBJECT_SEARCH_PATHS should therefore start with that same bucket
 * name as their first path segment, e.g. PRIVATE_OBJECT_DIR=/lumora-media/private
 * when R2_BUCKET_NAME=lumora-media.
 */

function requiredEnv(name: string): string {
  const v = process.env[name];
  if (!v) {
    throw new Error(
      `${name} must be set. Configure your Cloudflare R2 credentials as env vars.`,
    );
  }
  return v;
}

function makeClient(): S3Client {
  const accountId = requiredEnv("R2_ACCOUNT_ID");
  return new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    forcePathStyle: true,
    credentials: {
      accessKeyId: requiredEnv("R2_ACCESS_KEY_ID"),
      secretAccessKey: requiredEnv("R2_SECRET_ACCESS_KEY"),
    },
  });
}

let _client: S3Client | null = null;
function getClient(): S3Client {
  if (!_client) _client = makeClient();
  return _client;
}

export class ObjectNotFoundError extends Error {
  constructor() {
    super("Object not found");
    this.name = "ObjectNotFoundError";
    Object.setPrototypeOf(this, ObjectNotFoundError.prototype);
  }
}

interface ObjectMetadata {
  contentType?: string;
  size?: number;
}

/** Mimics the small slice of the GCS `File` interface that routes/storage.ts relies on. */
export class R2File {
  constructor(
    private readonly bucketName: string,
    private readonly key: string,
  ) {}

  async exists(): Promise<[boolean]> {
    try {
      await getClient().send(
        new HeadObjectCommand({ Bucket: this.bucketName, Key: this.key }),
      );
      return [true];
    } catch {
      return [false];
    }
  }

  async getMetadata(): Promise<[ObjectMetadata]> {
    const head = await getClient().send(
      new HeadObjectCommand({ Bucket: this.bucketName, Key: this.key }),
    );
    return [
      {
        contentType: head.ContentType,
        size: head.ContentLength,
      },
    ];
  }

  createReadStream(range?: { start: number; end: number }): Readable {
    const passthrough = new Readable({ read() {} });

    const rangeHeader = range ? `bytes=${range.start}-${range.end}` : undefined;

    getClient()
      .send(
        new GetObjectCommand({
          Bucket: this.bucketName,
          Key: this.key,
          Range: rangeHeader,
        }),
      )
      .then((result) => {
        const body = result.Body as Readable | undefined;
        if (!body) {
          passthrough.emit("error", new Error("Empty object body"));
          return;
        }
        body.on("data", (chunk) => passthrough.push(chunk));
        body.on("end", () => passthrough.push(null));
        body.on("error", (err) => passthrough.emit("error", err));
      })
      .catch((err) => passthrough.emit("error", err));

    return passthrough;
  }
}

export class ObjectStorageService {
  constructor() {}

  getPublicObjectSearchPaths(): Array<string> {
    const pathsStr = process.env.PUBLIC_OBJECT_SEARCH_PATHS || "";
    const paths = Array.from(
      new Set(
        pathsStr
          .split(",")
          .map((path) => path.trim())
          .filter((path) => path.length > 0),
      ),
    );
    if (paths.length === 0) {
      throw new Error(
        "PUBLIC_OBJECT_SEARCH_PATHS not set. Set it to a comma-separated list " +
          "of paths within your R2 bucket, e.g. /your-bucket-name/public.",
      );
    }
    return paths;
  }

  getPrivateObjectDir(): string {
    const dir = process.env.PRIVATE_OBJECT_DIR || "";
    if (!dir) {
      throw new Error(
        "PRIVATE_OBJECT_DIR not set. Set it to a path within your R2 bucket, " +
          "e.g. /your-bucket-name/private.",
      );
    }
    return dir;
  }

  async searchPublicObject(filePath: string): Promise<R2File | null> {
    for (const searchPath of this.getPublicObjectSearchPaths()) {
      const fullPath = `${searchPath}/${filePath}`;
      const { bucketName, objectName } = parseObjectPath(fullPath);
      const file = new R2File(bucketName, objectName);
      const [exists] = await file.exists();
      if (exists) return file;
    }
    return null;
  }

  async getObjectEntityUploadURL(): Promise<string> {
    const privateObjectDir = this.getPrivateObjectDir();
    const objectId = randomUUID();
    const fullPath = `${privateObjectDir}/uploads/${objectId}`;
    const { bucketName, objectName } = parseObjectPath(fullPath);

    const command = new PutObjectCommand({
      Bucket: bucketName,
      Key: objectName,
    });
    return getSignedUrl(getClient(), command, { expiresIn: 900 });
  }

  async getObjectEntityFile(objectPath: string): Promise<R2File> {
    if (!objectPath.startsWith("/objects/")) {
      throw new ObjectNotFoundError();
    }
    const parts = objectPath.slice(1).split("/");
    if (parts.length < 2) {
      throw new ObjectNotFoundError();
    }
    const entityId = parts.slice(1).join("/");
    let entityDir = this.getPrivateObjectDir();
    if (!entityDir.endsWith("/")) entityDir = `${entityDir}/`;
    const objectEntityPath = `${entityDir}${entityId}`;
    const { bucketName, objectName } = parseObjectPath(objectEntityPath);
    const file = new R2File(bucketName, objectName);
    const [exists] = await file.exists();
    if (!exists) throw new ObjectNotFoundError();
    return file;
  }

  normalizeObjectEntityPath(rawPath: string): string {
    // Presigned R2 upload URLs look like:
    // https://<account>.r2.cloudflarestorage.com/<bucket>/<key>?<signature-stuff>
    let url: URL;
    try {
      url = new URL(rawPath);
    } catch {
      return rawPath;
    }
    if (!url.hostname.endsWith(".r2.cloudflarestorage.com")) {
      return rawPath;
    }

    const rawObjectPath = url.pathname; // "/bucket/key..."

    let objectEntityDir = this.getPrivateObjectDir();
    if (!objectEntityDir.endsWith("/")) objectEntityDir = `${objectEntityDir}/`;

    if (!rawObjectPath.startsWith(objectEntityDir)) {
      return rawObjectPath;
    }

    const entityId = rawObjectPath.slice(objectEntityDir.length);
    return `/objects/${entityId}`;
  }
}

function parseObjectPath(path: string): {
  bucketName: string;
  objectName: string;
} {
  if (!path.startsWith("/")) path = `/${path}`;
  const pathParts = path.split("/");
  if (pathParts.length < 3) {
    throw new Error("Invalid path: must contain at least a bucket name");
  }
  const bucketName = pathParts[1];
  const objectName = pathParts.slice(2).join("/");
  return { bucketName, objectName };
}
