import * as FileSystem from "expo-file-system";

function getApiBase(): string {
  const domain = process.env.EXPO_PUBLIC_DOMAIN;
  if (domain) return `https://${domain}`;
  // Defensive fallback for web previews where the proxy is on the same host
  if (typeof location !== "undefined") {
    return `${location.protocol}//${location.host}`;
  }
  return "";
}

export function getMediaServingUrl(objectPath: string): string {
  return `${getApiBase()}/api/storage${objectPath}`;
}

export async function uploadMedia(
  localUri: string,
  mimeType: string,
  fileName?: string
): Promise<string> {
  const name = fileName ?? `upload_${Date.now()}`;

  let size = 1;
  try {
    const info = await FileSystem.getInfoAsync(localUri);
    if (info.exists && !info.isDirectory) {
      size = (info as { exists: true; size: number; isDirectory: boolean; modificationTime: number; uri: string }).size ?? 1;
    }
  } catch {}

  const base = getApiBase();
  const res = await fetch(`${base}/api/storage/uploads/request-url`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, size, contentType: mimeType }),
  });
  if (!res.ok) throw new Error("Failed to get upload URL");
  const { uploadURL, objectPath } = await res.json();

  const uploadResult = await FileSystem.uploadAsync(uploadURL, localUri, {
    httpMethod: "PUT",
    headers: { "Content-Type": mimeType },
  });
  if (uploadResult.status >= 400) {
    throw new Error(`Upload failed with status ${uploadResult.status}`);
  }

  return objectPath as string;
}
