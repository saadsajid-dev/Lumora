import * as FileSystem from "expo-file-system/legacy";

const LOG_PREFIX = "[uploadMedia]";

function getApiBase(): string {
  const domain = process.env.EXPO_PUBLIC_DOMAIN;
  console.log(`${LOG_PREFIX} getApiBase: EXPO_PUBLIC_DOMAIN="${domain}"`);
  if (domain) {
    const base = `https://${domain}`;
    console.log(`${LOG_PREFIX} getApiBase: using domain → "${base}"`);
    return base;
  }
  if (typeof location !== "undefined") {
    const base = `${location.protocol}//${location.host}`;
    console.log(`${LOG_PREFIX} getApiBase: fallback to location → "${base}"`);
    return base;
  }
  console.warn(`${LOG_PREFIX} getApiBase: NO domain available — API calls will fail!`);
  return "";
}

export function getMediaServingUrl(objectPath: string): string {
  const url = `${getApiBase()}/api/storage${objectPath}`;
  console.log(`${LOG_PREFIX} getMediaServingUrl: "${objectPath}" → "${url}"`);
  return url;
}

export async function uploadMedia(
  localUri: string,
  mimeType: string,
  fileName?: string
): Promise<string> {
  const name = fileName ?? `upload_${Date.now()}`;
  console.log(`${LOG_PREFIX} uploadMedia START — uri="${localUri}" mimeType="${mimeType}" name="${name}"`);

  let size = 1;
  try {
    console.log(`${LOG_PREFIX} getInfoAsync — checking file: "${localUri}"`);
    const info = await FileSystem.getInfoAsync(localUri);
    console.log(`${LOG_PREFIX} getInfoAsync result:`, JSON.stringify(info));
    if (info.exists && !info.isDirectory) {
      size = (info as { exists: true; size: number; isDirectory: boolean; modificationTime: number; uri: string }).size ?? 1;
    }
  } catch (err) {
    console.warn(`${LOG_PREFIX} getInfoAsync threw (using size=1):`, String(err));
  }

  const base = getApiBase();
  const requestUrl = `${base}/api/storage/uploads/request-url`;
  console.log(`${LOG_PREFIX} POST ${requestUrl} — { name, size: ${size}, contentType: "${mimeType}" }`);

  let uploadURL: string;
  let objectPath: string;
  try {
    const res = await fetch(requestUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, size, contentType: mimeType }),
    });
    console.log(`${LOG_PREFIX} request-url response status: ${res.status}`);
    if (!res.ok) {
      const body = await res.text();
      console.error(`${LOG_PREFIX} request-url FAILED — status=${res.status} body="${body}"`);
      throw new Error(`request-url failed: ${res.status} ${body}`);
    }
    const json = await res.json();
    uploadURL = json.uploadURL;
    objectPath = json.objectPath;
    console.log(`${LOG_PREFIX} request-url OK — uploadURL="${uploadURL}" objectPath="${objectPath}"`);
  } catch (err) {
    console.error(`${LOG_PREFIX} fetch to request-url threw:`, String(err));
    throw err;
  }

  console.log(`${LOG_PREFIX} Reading local file into memory — "${localUri}"`);
  let blob: Blob;
  try {
    const fileResponse = await fetch(localUri);
    console.log(`${LOG_PREFIX} local file fetch status=${fileResponse.status}`);
    blob = await fileResponse.blob();
    console.log(`${LOG_PREFIX} local file blob size=${blob.size} type="${blob.type}"`);
  } catch (err) {
    console.error(`${LOG_PREFIX} READING LOCAL FILE THREW:`, String(err));
    throw err;
  }

  console.log(`${LOG_PREFIX} PUT upload START — "${uploadURL}"`);
  let uploadStatus: number;
  let uploadBodyText: string;
  try {
    const putResponse = await fetch(uploadURL, {
      method: "PUT",
      headers: { "Content-Type": mimeType },
      body: blob,
    });

    uploadStatus = putResponse.status;
    uploadBodyText = await putResponse.text().catch(() => "");
    console.log(`${LOG_PREFIX} PUT upload result — status=${uploadStatus} body="${uploadBodyText.slice(0, 300)}"`);
  } catch (err) {
    console.error(`${LOG_PREFIX} PUT UPLOAD TO R2 THREW:`, String(err));
    throw err;
  }

  if (uploadStatus >= 400) {
    console.error(`${LOG_PREFIX} PUT upload HTTP error — status=${uploadStatus} body="${uploadBodyText.slice(0, 500)}"`);
    throw new Error(`Upload failed with status ${uploadStatus}: ${uploadBodyText.slice(0, 200)}`);
  }

  console.log(`${LOG_PREFIX} uploadMedia DONE — objectPath="${objectPath}"`);
  return objectPath as string;
}
