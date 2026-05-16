import type { Waypoint } from "@workspace/api-client-react";
import { getMediaServingUrl } from "./uploadMedia";

// ─── Types ─────────────────────────────────────────────────────────────────
type LocalBlock = {
  id: string;
  type: "text" | "image" | "audio" | "video";
  text?: string;
  url?: string;
};

// ─── Helpers ───────────────────────────────────────────────────────────────
function formatDate(date: Date): string {
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

function esc(s: string): string {
  return (s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getEffectiveBlocks(wp: Waypoint): LocalBlock[] {
  const stored = wp.storyBlocks as LocalBlock[] | null | undefined;
  if (stored && stored.length > 0) {
    return stored.map((b) => ({
      id: b.id,
      type: b.type as "text" | "image" | "audio" | "video",
      text: b.text,
      url: b.url,
    }));
  }
  const result: LocalBlock[] = [];
  if (wp.message) result.push({ id: "t0", type: "text", text: wp.message });
  const atts =
    wp.mediaAttachments && wp.mediaAttachments.length > 0
      ? wp.mediaAttachments
      : wp.mediaUrl && wp.mediaType
      ? [{ url: wp.mediaUrl, type: wp.mediaType }]
      : [];
  for (const att of atts) {
    const t = att.type === "photo" ? "image" : (att.type as "audio" | "video");
    result.push({ id: att.url, type: t, url: att.url });
  }
  return result;
}

// ─── Design tokens ─────────────────────────────────────────────────────────
const STOP_ACCENTS = ["#2D6E4E", "#E84855", "#FF9F1C", "#7B61FF", "#0084C8"];
const TAPE_COLORS = [
  "rgba(255,235,59,0.70)",
  "rgba(255,183,77,0.60)",
  "rgba(156,204,101,0.60)",
  "rgba(144,202,249,0.60)",
  "rgba(240,98,146,0.55)",
];
const PHOTO_TILTS = [-3.5, 2.8, -1.5, 3.2, -2.1, 1.8, -4.0, 2.3];

function stopAccent(i: number) { return STOP_ACCENTS[i % STOP_ACCENTS.length]; }
function tapeColor(i: number) { return TAPE_COLORS[i % TAPE_COLORS.length]; }
function photoTilt(i: number) { return PHOTO_TILTS[i % PHOTO_TILTS.length]; }

// ─── OSM Tile Map ──────────────────────────────────────────────────────────
function latLngToPixel(lat: number, lng: number, zoom: number): { px: number; py: number } {
  const n = Math.pow(2, zoom) * 256;
  const px = ((lng + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const py = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { px, py };
}

function latLngToTile(lat: number, lng: number, zoom: number): { tx: number; ty: number } {
  const n = Math.pow(2, zoom);
  const tx = Math.floor(((lng + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const ty = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
  );
  return { tx, ty };
}

function selectZoom(lats: number[], lngs: number[]): number {
  if (lats.length <= 1) return 15;
  const maxSpan = Math.max(
    Math.max(...lats) - Math.min(...lats),
    Math.max(...lngs) - Math.min(...lngs)
  );
  if (maxSpan < 0.001) return 17;
  if (maxSpan < 0.005) return 16;
  if (maxSpan < 0.02) return 14;
  if (maxSpan < 0.05) return 13;
  if (maxSpan < 0.1) return 12;
  if (maxSpan < 0.5) return 11;
  return 9;
}

function buildOsmMap(wps: Array<{ lat: number; lng: number; label: string }>): string {
  if (wps.length === 0) return "";
  const lats = wps.map((w) => w.lat);
  const lngs = wps.map((w) => w.lng);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
  const latPad = Math.max((maxLat - minLat) * 0.3, 0.004);
  const lngPad = Math.max((maxLng - minLng) * 0.3, 0.004);
  const zoom = selectZoom(lats, lngs);
  const { tx: txMin, ty: tyMin } = latLngToTile(maxLat + latPad, minLng - lngPad, zoom);
  const { tx: txMax, ty: tyMax } = latLngToTile(minLat - latPad, maxLng + lngPad, zoom);
  const canvasW = (txMax - txMin + 1) * 256;
  const canvasH = (tyMax - tyMin + 1) * 256;
  const scale = Math.min(370 / canvasW, 200 / canvasH, 1);
  const dispW = Math.round(canvasW * scale);
  const dispH = Math.round(canvasH * scale);

  let tiles = "";
  for (let ty = tyMin; ty <= tyMax; ty++) {
    for (let tx = txMin; tx <= txMax; tx++) {
      const x = ((tx - txMin) * 256 * scale).toFixed(1);
      const y = ((ty - tyMin) * 256 * scale).toFixed(1);
      const w = (256 * scale).toFixed(1);
      tiles += `<img src="https://tile.openstreetmap.org/${zoom}/${tx}/${ty}.png" style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${w}px;"/>`;
    }
  }

  function px(lat: number, lng: number): { x: number; y: number } {
    const { px: gx, py: gy } = latLngToPixel(lat, lng, zoom);
    return { x: (gx - txMin * 256) * scale, y: (gy - tyMin * 256) * scale };
  }

  let svg = "";
  if (wps.length > 1) {
    // Draw a curved dashed path connecting stops
    let d = "";
    for (let i = 0; i < wps.length; i++) {
      const { x, y } = px(wps[i].lat, wps[i].lng);
      if (i === 0) d += `M${x.toFixed(1)},${y.toFixed(1)}`;
      else {
        const prev = px(wps[i - 1].lat, wps[i - 1].lng);
        const mx = ((prev.x + x) / 2).toFixed(1);
        const my = ((prev.y + y) / 2).toFixed(1);
        d += ` Q${mx},${(parseFloat(my) - 12).toFixed(1)} ${x.toFixed(1)},${y.toFixed(1)}`;
      }
    }
    svg += `<path d="${d}" fill="none" stroke="#E84855" stroke-width="2" stroke-dasharray="5,4" stroke-linecap="round" opacity="0.85"/>`;
  }
  for (let i = 0; i < wps.length; i++) {
    const { x, y } = px(wps[i].lat, wps[i].lng);
    const c = STOP_ACCENTS[i % STOP_ACCENTS.length];
    const r = Math.max(10, Math.round(13 * Math.min(scale, 1)));
    const fs = Math.max(8, Math.round(10 * Math.min(scale, 1)));
    svg += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${c}" stroke="white" stroke-width="2.5"/>`;
    svg += `<text x="${x.toFixed(1)}" y="${(y + fs * 0.38).toFixed(1)}" text-anchor="middle" font-size="${fs}" font-weight="bold" fill="white" font-family="Arial,sans-serif">${esc(wps[i].label)}</text>`;
  }

  return `<div style="position:relative;width:${dispW}px;height:${dispH}px;border-radius:0;overflow:hidden;">
${tiles}
<svg style="position:absolute;left:0;top:0;width:${dispW}px;height:${dispH}px;" xmlns="http://www.w3.org/2000/svg">${svg}</svg>
<div style="position:absolute;bottom:3px;right:5px;font-size:7px;color:#444;background:rgba(255,255,255,0.85);padding:2px 4px;border-radius:2px;font-family:sans-serif;">© OpenStreetMap</div>
</div>`;
}

// ─── Polaroid photo renderer ────────────────────────────────────────────────
function renderPolaroid(
  url: string,
  caption: string | undefined,
  tiltDeg: number,
  tapeIdx: number,
  size = 160
): string {
  const tc = tapeColor(tapeIdx);
  const tapeRot = tapeIdx % 2 === 0 ? -3 : 2;
  return `<div style="position:relative;display:inline-block;background:#fff;padding:7px 7px ${caption ? "30px" : "22px"};box-shadow:3px 5px 22px rgba(0,0,0,0.22),0 1px 4px rgba(0,0,0,0.08);transform:rotate(${tiltDeg}deg);margin:8px 6px;vertical-align:top;z-index:1;">
  <div style="position:absolute;top:-7px;left:50%;transform:translateX(-50%) rotate(${tapeRot}deg);width:54px;height:13px;background:${tc};border-radius:2px;"></div>
  <img src="${esc(url)}" style="width:${size}px;height:${size}px;object-fit:cover;display:block;"/>
  ${caption ? `<div style="padding:4px 2px 0;font-size:12px;font-family:'Caveat',cursive;color:#5C4033;text-align:center;line-height:1.3;max-width:${size}px;">${esc(caption.slice(0, 55))}</div>` : ""}
</div>`;
}

// ─── Journey connector ──────────────────────────────────────────────────────
function renderConnector(accent: string, label?: string): string {
  const id = accent.replace("#", "").replace(/[(),. ]/g, "");
  return `<div style="display:flex;flex-direction:column;align-items:center;padding:4px 0 0;background:#FFFDF5;">
  <svg width="70" height="70" viewBox="0 0 70 70" xmlns="http://www.w3.org/2000/svg" style="overflow:visible;">
    <defs>
      <marker id="a${id}" markerWidth="7" markerHeight="7" refX="3.5" refY="3.5" orient="auto">
        <polygon points="0,0 7,3.5 0,7" fill="${accent}"/>
      </marker>
    </defs>
    <path d="M35,4 C12,16 58,38 35,65" stroke="${accent}" stroke-width="2.2" stroke-dasharray="6,4.5" fill="none" stroke-linecap="round" marker-end="url(#a${id})"/>
  </svg>
  ${label ? `<div style="font-family:'Caveat',cursive;font-size:15px;color:${accent};margin-top:-4px;letter-spacing:0.5px;">${esc(label)}</div>` : ""}
</div>`;
}

// ─── Stop section ───────────────────────────────────────────────────────────
function buildStop(wp: Waypoint, index: number, total: number, creatorName: string): string {
  const blocks = getEffectiveBlocks(wp);
  const imageBlocks = blocks.filter((b) => b.type === "image" && b.url);
  const textBlocks = blocks.filter((b) => b.type === "text" && b.text);
  const hasAudio = blocks.some((b) => b.type === "audio");
  const accent = stopAccent(index);

  // Build photos HTML
  let photosHtml = "";
  if (imageBlocks.length === 1) {
    const cap = textBlocks[0]?.text;
    photosHtml = `<div style="text-align:center;margin:10px 0 16px;padding:0 20px;">
      ${renderPolaroid(getMediaServingUrl(imageBlocks[0].url!), cap, photoTilt(0), index, 200)}
    </div>`;
  } else if (imageBlocks.length === 2) {
    photosHtml = `<div style="text-align:center;margin:10px 0 16px;line-height:0;padding:0 8px;">
      ${renderPolaroid(getMediaServingUrl(imageBlocks[0].url!), undefined, photoTilt(0), index, 155)}
      ${renderPolaroid(getMediaServingUrl(imageBlocks[1].url!), undefined, photoTilt(1), index + 1, 155)}
    </div>`;
  } else if (imageBlocks.length >= 3) {
    const shown = imageBlocks.slice(0, 4);
    const extra = imageBlocks.length - 4;
    photosHtml = `<div style="margin:10px 0 16px;padding:0 8px;line-height:0;">
      <div style="text-align:center;">
        ${shown.slice(0, 2).map((b, i) =>
          renderPolaroid(getMediaServingUrl(b.url!), undefined, photoTilt(i), index + i, 145)
        ).join("")}
      </div>
      <div style="text-align:center;margin-top:4px;">
        ${shown.slice(2, 4).map((b, i) =>
          renderPolaroid(getMediaServingUrl(b.url!), undefined, photoTilt(i + 2), index + i + 2, 145)
        ).join("")}
        ${extra > 0 ? `<div style="display:inline-block;background:white;width:80px;height:80px;border-radius:4px;box-shadow:2px 3px 10px rgba(0,0,0,0.15);margin:8px 6px;vertical-align:middle;font-family:'Caveat',cursive;font-size:22px;color:#8B7355;text-align:center;line-height:80px;">+${extra}</div>` : ""}
      </div>
    </div>`;
  }

  // Render text blocks that don't pair with photos
  const textStart = imageBlocks.length === 1 && textBlocks.length > 0 ? 1 : 0;
  const textHtml = textBlocks.slice(textStart).map((b, i) => {
    const isFirst = i === 0;
    const size = isFirst ? 21 : 18;
    return `<p style="font-family:'Caveat',cursive;font-size:${size}px;color:#3D2B1F;line-height:1.55;margin:${isFirst ? "4px 0 6px" : "0 0 6px"};padding:0 26px;font-style:${isFirst ? "normal" : "italic"};">${esc(b.text ?? "")}</p>`;
  }).join("");

  const audioHtml = hasAudio
    ? `<div style="margin:8px 26px;display:inline-flex;align-items:center;gap:8px;background:rgba(232,72,85,0.08);border-left:3px solid #E84855;padding:8px 14px;border-radius:0 8px 8px 0;">
        <span style="font-size:16px;">🎙</span>
        <span style="font-family:'Caveat',cursive;font-size:17px;color:#E84855;">voice memory</span>
      </div>`
    : "";

  return `<div style="background:#FFFDF5;position:relative;overflow:visible;">
  <!-- Accent stripe -->
  <div style="height:4px;background:${accent};"></div>

  <!-- Stop header -->
  <div style="padding:22px 26px 4px;display:flex;align-items:flex-start;gap:12px;">
    <div style="width:36px;height:36px;border-radius:50%;background:${accent};display:flex;align-items:center;justify-content:center;font-family:'Caveat',cursive;font-size:19px;font-weight:700;color:white;flex-shrink:0;box-shadow:0 3px 10px rgba(0,0,0,0.18);margin-top:3px;">${index + 1}</div>
    <div style="flex:1;">
      <div style="font-family:'Caveat',cursive;font-size:11px;color:${accent};letter-spacing:2.5px;text-transform:uppercase;margin-bottom:4px;">Memory ${index + 1} of ${total}</div>
      <div style="font-family:'Caveat',cursive;font-size:30px;font-weight:700;color:#2C1810;line-height:1.1;">${esc(wp.title)}</div>
    </div>
  </div>

  ${photosHtml}
  ${textHtml}
  ${audioHtml}

  <!-- Coords -->
  <div style="padding:6px 26px 20px;font-family:'Courier New',monospace;font-size:9px;color:rgba(0,0,0,0.22);letter-spacing:0.5px;">${wp.latitude.toFixed(5)}°N  ${wp.longitude.toFixed(5)}°E</div>
</div>${index < total - 1 ? renderConnector(accent) : ""}`;
}

// ─── Main export ─────────────────────────────────────────────────────────────
export function generateMemoirHtml(params: {
  tour: { title: string; creatorName: string };
  waypoints: Waypoint[];
  routeCoords: Array<{ lat: number; lng: number }>;
  totalDistanceMeters: number;
}): string {
  const { tour, waypoints, totalDistanceMeters } = params;
  const date = formatDate(new Date());

  const mapPoints = waypoints.map((wp, i) => ({
    lat: wp.latitude,
    lng: wp.longitude,
    label: String(i + 1),
  }));
  const mapHtml = buildOsmMap(mapPoints);
  const stopsHtml = waypoints
    .map((wp, i) => buildStop(wp, i, waypoints.length, tour.creatorName))
    .join("");

  const imageCount = waypoints.reduce(
    (a, wp) => a + getEffectiveBlocks(wp).filter((b) => b.type === "image").length,
    0
  );

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<link href="https://fonts.googleapis.com/css2?family=Caveat:wght@400;700&display=swap" rel="stylesheet"/>
<style>
* { box-sizing:border-box; margin:0; padding:0; }
body { background:#FFFDF5; max-width:430px; margin:0 auto; overflow-x:hidden; }
</style>
</head>
<body>

<!-- ── Cinematic Cover ── -->
<div style="min-height:680px;background:linear-gradient(155deg,#1A0508 0%,#2D0F1A 38%,#6B1830 62%,#E84855 85%,#FF9F1C 100%);padding:64px 32px 52px;display:flex;flex-direction:column;justify-content:flex-end;position:relative;overflow:hidden;">
  <!-- Decorative tape strips on cover -->
  <div style="position:absolute;top:28px;left:-10px;width:90px;height:16px;background:rgba(255,235,59,0.40);transform:rotate(42deg);pointer-events:none;"></div>
  <div style="position:absolute;top:52px;right:14px;width:64px;height:13px;background:rgba(255,183,77,0.35);transform:rotate(-11deg);pointer-events:none;"></div>
  <div style="position:absolute;top:76px;left:52px;font-family:'Caveat',cursive;font-size:20px;color:rgba(255,255,255,0.28);transform:rotate(-7deg);pointer-events:none;">memories ✦</div>
  <!-- Glow -->
  <div style="position:absolute;top:-70px;right:-70px;width:300px;height:300px;background:radial-gradient(circle,rgba(255,159,28,0.18) 0%,transparent 70%);pointer-events:none;"></div>

  <div style="position:relative;">
    <div style="font-family:'Caveat',cursive;font-size:13px;letter-spacing:4px;color:rgba(255,255,255,0.45);margin-bottom:10px;">✦  L U M O R A</div>
    <div style="font-size:46px;font-weight:900;color:white;line-height:1.02;letter-spacing:-1.5px;margin-bottom:14px;font-family:Georgia,serif;">${esc(tour.title)}</div>
    <div style="font-family:'Caveat',cursive;font-size:22px;color:rgba(255,255,255,0.78);margin-bottom:4px;">by ${esc(tour.creatorName)}</div>
    <div style="font-family:'Caveat',cursive;font-size:15px;color:rgba(255,255,255,0.38);">${date}</div>

    <!-- Stats -->
    <div style="margin-top:44px;display:flex;flex-wrap:wrap;gap:8px;">
      <div style="background:rgba(255,255,255,0.13);border:1px solid rgba(255,255,255,0.22);border-radius:6px;padding:10px 18px;">
        <div style="font-family:'Caveat',cursive;font-size:34px;font-weight:700;color:white;line-height:1;">${waypoints.length}</div>
        <div style="font-family:'Caveat',cursive;font-size:13px;color:rgba(255,255,255,0.5);">places</div>
      </div>
      ${imageCount > 0 ? `<div style="background:rgba(255,255,255,0.13);border:1px solid rgba(255,255,255,0.22);border-radius:6px;padding:10px 18px;">
        <div style="font-family:'Caveat',cursive;font-size:34px;font-weight:700;color:white;line-height:1;">${imageCount}</div>
        <div style="font-family:'Caveat',cursive;font-size:13px;color:rgba(255,255,255,0.5);">photos</div>
      </div>` : ""}
      ${totalDistanceMeters > 0 ? `<div style="background:rgba(255,255,255,0.13);border:1px solid rgba(255,255,255,0.22);border-radius:6px;padding:10px 18px;">
        <div style="font-family:'Caveat',cursive;font-size:30px;font-weight:700;color:white;line-height:1;">${formatDistance(totalDistanceMeters)}</div>
        <div style="font-family:'Caveat',cursive;font-size:13px;color:rgba(255,255,255,0.5);">explored</div>
      </div>` : ""}
    </div>
  </div>
</div>

<!-- ── Route map in scrapbook frame ── -->
<div style="background:#FFFDF5;padding:28px 24px 22px;">
  <div style="font-family:'Caveat',cursive;font-size:26px;color:#5C4033;margin-bottom:14px;">✈  The Route</div>
  <div style="background:white;padding:8px;box-shadow:3px 5px 20px rgba(0,0,0,0.14);transform:rotate(-0.4deg);position:relative;display:inline-block;width:100%;">
    <!-- Tape on map -->
    <div style="position:absolute;top:-7px;left:50%;transform:translateX(-50%) rotate(2deg);width:74px;height:13px;background:rgba(255,235,59,0.65);border-radius:2px;z-index:2;"></div>
    <div style="display:flex;justify-content:center;overflow:hidden;">${mapHtml}</div>
  </div>
  <!-- Stop pills -->
  <div style="margin-top:20px;display:flex;flex-wrap:wrap;gap:8px;">
    ${waypoints.map((wp, i) => {
      const c = STOP_ACCENTS[i % STOP_ACCENTS.length];
      return `<div style="display:inline-flex;align-items:center;gap:6px;background:white;border-radius:20px;padding:5px 13px 5px 5px;box-shadow:1px 2px 8px rgba(0,0,0,0.08);">
        <div style="width:20px;height:20px;border-radius:50%;background:${c};display:flex;align-items:center;justify-content:center;font-family:'Caveat',cursive;font-size:12px;font-weight:700;color:white;">${i + 1}</div>
        <span style="font-family:'Caveat',cursive;font-size:16px;color:#5C4033;">${esc(wp.title)}</span>
      </div>`;
    }).join("")}
  </div>
</div>

<!-- ── Memory pages ── -->
${stopsHtml}

<!-- ── Closing ── -->
<div style="background:#FFFDF5;padding:52px 36px 64px;text-align:center;border-top:2px dashed rgba(0,0,0,0.08);">
  <div style="font-family:'Caveat',cursive;font-size:54px;color:#E84855;margin-bottom:12px;line-height:1;">✦</div>
  <div style="font-family:'Caveat',cursive;font-size:38px;font-weight:700;color:#2C1810;margin-bottom:12px;">The End</div>
  <div style="font-family:'Caveat',cursive;font-size:21px;color:#8B7355;line-height:1.6;">A memory crafted with love<br/>by ${esc(tour.creatorName)}</div>
  <div style="margin-top:40px;font-family:'Courier New',monospace;font-size:9px;color:rgba(0,0,0,0.18);">Made with Lumora · Map data © OpenStreetMap</div>
</div>

</body>
</html>`;
}
