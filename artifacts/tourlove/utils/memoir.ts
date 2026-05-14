import type { Waypoint } from "@workspace/api-client-react";
import { getMediaServingUrl } from "./uploadMedia";

type LocalBlock = {
  id: string;
  type: "text" | "image" | "audio" | "video";
  text?: string;
  url?: string;
};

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

function getEffectiveBlocks(wp: Waypoint): LocalBlock[] {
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
    const type = att.type === "photo" ? "image" : (att.type as "audio" | "video");
    result.push({ id: att.url, type, url: att.url });
  }
  return result;
}

// ─── OSM Tile Map ──────────────────────────────────────────────────────────
function latLngToPixel(lat: number, lng: number, zoom: number): { px: number; py: number } {
  const n = Math.pow(2, zoom) * 256;
  const px = ((lng + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const py =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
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
  const latSpan = Math.max(...lats) - Math.min(...lats);
  const lngSpan = Math.max(...lngs) - Math.min(...lngs);
  const maxSpan = Math.max(latSpan, lngSpan);
  if (maxSpan < 0.001) return 17;
  if (maxSpan < 0.005) return 16;
  if (maxSpan < 0.02) return 14;
  if (maxSpan < 0.05) return 13;
  if (maxSpan < 0.1) return 12;
  if (maxSpan < 0.5) return 11;
  return 9;
}

function buildOsmMapHtml(wps: Array<{ lat: number; lng: number; label: string }>): string {
  if (wps.length === 0) {
    return `<div style="height:200px;background:#F8F1EE;border-radius:14px;display:flex;align-items:center;justify-content:center;">
      <span style="color:#C89898;font-size:14px;font-family:sans-serif;">No locations mapped</span></div>`;
  }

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

  const maxW = 360, maxH = 220;
  const scale = Math.min(maxW / canvasW, maxH / canvasH, 1);
  const dispW = Math.round(canvasW * scale);
  const dispH = Math.round(canvasH * scale);

  let tileHtml = "";
  for (let ty = tyMin; ty <= tyMax; ty++) {
    for (let tx = txMin; tx <= txMax; tx++) {
      const x = ((tx - txMin) * 256 * scale).toFixed(1);
      const y = ((ty - tyMin) * 256 * scale).toFixed(1);
      const w = (256 * scale).toFixed(1);
      tileHtml += `<img src="https://tile.openstreetmap.org/${zoom}/${tx}/${ty}.png" style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${w}px;" />`;
    }
  }

  function toPixel(lat: number, lng: number): { x: number; y: number } {
    const { px, py } = latLngToPixel(lat, lng, zoom);
    return { x: (px - txMin * 256) * scale, y: (py - tyMin * 256) * scale };
  }

  const markerColors = ["#34C759", "#E84855", "#FF9F1C", "#007AFF", "#AF52DE", "#FF3B30"];
  let svgContent = "";

  if (wps.length > 1) {
    const pts = wps.map((w) => { const p = toPixel(w.lat, w.lng); return `${p.x.toFixed(1)},${p.y.toFixed(1)}`; }).join(" ");
    const sw = Math.max(2, (3 * scale)).toFixed(1);
    const dl = Math.max(6, (10 * scale)).toFixed(1);
    const dg = Math.max(3, (5 * scale)).toFixed(1);
    svgContent += `<polyline points="${pts}" fill="none" stroke="#E84855" stroke-width="${sw}" stroke-dasharray="${dl},${dg}" stroke-linecap="round" opacity="0.85"/>`;
  }

  for (let i = 0; i < wps.length; i++) {
    const { x, y } = toPixel(wps[i].lat, wps[i].lng);
    const color = markerColors[i % markerColors.length];
    const r = Math.max(9, Math.round(14 * Math.min(scale, 1)));
    const fs = Math.max(8, Math.round(11 * Math.min(scale, 1)));
    svgContent += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${color}" stroke="white" stroke-width="2.5"/>`;
    svgContent += `<text x="${x.toFixed(1)}" y="${(y + fs * 0.38).toFixed(1)}" text-anchor="middle" font-size="${fs}" font-weight="bold" fill="white" font-family="Arial,sans-serif">${esc(wps[i].label)}</text>`;
  }

  return `<div style="position:relative;width:${dispW}px;height:${dispH}px;border-radius:14px;overflow:hidden;border:2px solid #F0DDD8;box-shadow:0 4px 20px rgba(0,0,0,0.12);">
${tileHtml}
<svg style="position:absolute;left:0;top:0;width:${dispW}px;height:${dispH}px;" xmlns="http://www.w3.org/2000/svg">${svgContent}</svg>
<div style="position:absolute;bottom:4px;right:6px;font-size:8px;color:#444;background:rgba(255,255,255,0.88);padding:2px 5px;border-radius:3px;font-family:Arial,sans-serif;">© OpenStreetMap contributors</div>
</div>`;
}

// ─── Story block rendering ─────────────────────────────────────────────────
function renderBlock(block: LocalBlock, idx: number): string {
  if (block.type === "text" && block.text) {
    return `<div style="background:#FFF8F5;border-left:3px solid #E84855;padding:16px 18px;border-radius:0 10px 10px 0;margin:12px 0;font-size:15px;line-height:1.75;color:#2D2D2D;white-space:pre-wrap;font-family:Georgia,serif;">${esc(block.text)}</div>`;
  }
  if (block.type === "image" && block.url) {
    const url = getMediaServingUrl(block.url);
    const tilt = idx % 2 === 0 ? "-1.5deg" : "1.5deg";
    return `<div style="text-align:center;margin:18px 0;">
  <div style="display:inline-block;background:white;padding:10px 10px 30px;box-shadow:0 4px 20px rgba(0,0,0,0.14);transform:rotate(${tilt});">
    <img src="${esc(url)}" style="width:260px;max-height:200px;object-fit:cover;display:block;" />
  </div>
</div>`;
  }
  if (block.type === "audio") {
    return `<div style="background:#FFF0EE;border-radius:10px;padding:12px 16px;margin:10px 0;display:flex;align-items:center;gap:10px;font-family:sans-serif;">
  <span style="font-size:18px;">🎙️</span>
  <span style="font-size:14px;color:#E84855;font-weight:600;">Voice memory</span>
</div>`;
  }
  if (block.type === "video") {
    return `<div style="background:#EEF4FF;border-radius:10px;padding:12px 16px;margin:10px 0;display:flex;align-items:center;gap:10px;font-family:sans-serif;">
  <span style="font-size:18px;">🎬</span>
  <span style="font-size:14px;color:#4A7FFF;font-weight:600;">Video memory</span>
</div>`;
  }
  return "";
}

function buildStopSection(wp: Waypoint, index: number, total: number): string {
  const blocks = getEffectiveBlocks(wp);
  const blocksHtml = blocks.map((b, i) => renderBlock(b, i)).join("");
  const stopColors = ["#34C759", "#E84855", "#FF9F1C", "#007AFF", "#AF52DE", "#FF3B30", "#4ECDC4"];
  const color = index === 0 ? "#34C759" : index === total - 1 ? "#E84855" : stopColors[index % stopColors.length];

  return `<div style="background:white;page-break-inside:avoid;">
  <div style="padding:28px 24px 0;">
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px;">
      <div style="width:34px;height:34px;border-radius:50%;background:${color};display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:13px;font-weight:700;color:white;text-align:center;line-height:34px;font-family:sans-serif;">${index + 1}</div>
      <div>
        <div style="font-size:10px;color:#E84855;letter-spacing:2px;text-transform:uppercase;font-weight:700;margin-bottom:3px;font-family:sans-serif;">Memory ${index + 1} of ${total}</div>
        <div style="font-size:24px;font-weight:700;color:#1A1A1A;line-height:1.2;font-family:Georgia,serif;">${esc(wp.title)}</div>
      </div>
    </div>
    <div style="height:2px;background:linear-gradient(90deg,${color} 0%,rgba(232,72,85,0) 100%);margin-bottom:18px;"></div>
    ${blocksHtml || `<div style="color:#999;font-style:italic;font-size:14px;font-family:Georgia,serif;">A quiet moment.</div>`}
    <div style="font-size:11px;color:#CCC;margin-top:14px;padding-bottom:24px;font-family:sans-serif;">
      ${wp.latitude.toFixed(5)}°N, ${wp.longitude.toFixed(5)}°E
    </div>
  </div>
  <div style="height:10px;background:#FFF5F0;"></div>
</div>`;
}

// ─── Main export ───────────────────────────────────────────────────────────
export function generateMemoirHtml(params: {
  tour: { title: string; creatorName: string };
  waypoints: Waypoint[];
  routeCoords: Array<{ lat: number; lng: number }>;
  totalDistanceMeters: number;
}): string {
  const { tour, waypoints, routeCoords, totalDistanceMeters } = params;
  const date = formatDate(new Date());

  const mapPoints = waypoints.map((wp, i) => ({
    lat: wp.latitude,
    lng: wp.longitude,
    label: String(i + 1),
  }));
  const mapHtml = buildOsmMapHtml(mapPoints);

  const stopsHtml = waypoints.map((wp, i) => buildStopSection(wp, i, waypoints.length)).join("");

  const photoCount = waypoints.reduce((acc, wp) => {
    return acc + getEffectiveBlocks(wp).filter((b) => b.type === "image").length;
  }, 0);

  const totalBlocks = waypoints.reduce((acc, wp) => acc + getEffectiveBlocks(wp).length, 0);

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: Georgia, 'Times New Roman', serif; background: #FFF9F6; color: #1A1A1A; max-width: 420px; margin: 0 auto; }
</style>
</head>
<body>

<!-- Cover -->
<div style="background:linear-gradient(150deg,#E84855 0%,#FF6B35 55%,#FF9F1C 100%);min-height:520px;padding:60px 32px 48px;display:flex;flex-direction:column;justify-content:flex-end;">
  <div style="font-size:12px;letter-spacing:3px;text-transform:uppercase;color:rgba(255,255,255,0.65);font-family:sans-serif;margin-bottom:10px;">✦ Lumora Memory</div>
  <div style="font-size:46px;font-weight:700;color:white;line-height:1.1;margin-bottom:14px;letter-spacing:-1px;">${esc(tour.title)}</div>
  <div style="font-size:17px;color:rgba(255,255,255,0.88);margin-bottom:6px;font-family:sans-serif;">A story from ${esc(tour.creatorName)}</div>
  <div style="font-size:13px;color:rgba(255,255,255,0.55);font-family:sans-serif;">${date}</div>
  <div style="margin-top:36px;display:flex;gap:28px;">
    <div>
      <div style="font-size:34px;font-weight:700;color:white;font-family:sans-serif;">${waypoints.length}</div>
      <div style="font-size:10px;color:rgba(255,255,255,0.65);letter-spacing:1.5px;text-transform:uppercase;font-family:sans-serif;">Places</div>
    </div>
    <div>
      <div style="font-size:34px;font-weight:700;color:white;font-family:sans-serif;">${totalBlocks}</div>
      <div style="font-size:10px;color:rgba(255,255,255,0.65);letter-spacing:1.5px;text-transform:uppercase;font-family:sans-serif;">Memories</div>
    </div>
    <div>
      <div style="font-size:34px;font-weight:700;color:white;font-family:sans-serif;">${formatDistance(totalDistanceMeters)}</div>
      <div style="font-size:10px;color:rgba(255,255,255,0.65);letter-spacing:1.5px;text-transform:uppercase;font-family:sans-serif;">Explored</div>
    </div>
  </div>
</div>

<!-- Map section -->
<div style="background:white;padding:28px 24px;page-break-after:always;">
  <div style="font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#E84855;font-weight:700;margin-bottom:8px;font-family:sans-serif;">Your Route</div>
  <div style="font-size:22px;font-weight:700;color:#1A1A1A;margin-bottom:18px;">${esc(tour.title)}</div>
  <div style="display:flex;justify-content:center;">
    ${mapHtml}
  </div>
  <div style="margin-top:20px;display:flex;flex-wrap:wrap;gap:10px;">
    ${waypoints.map((wp, i) => {
      const colors = ["#34C759","#E84855","#FF9F1C","#007AFF","#AF52DE","#FF3B30"];
      const c = i === 0 ? "#34C759" : i === waypoints.length-1 ? "#E84855" : colors[i % colors.length];
      return `<div style="display:flex;align-items:center;gap:6px;font-family:sans-serif;">
        <div style="width:20px;height:20px;border-radius:50%;background:${c};display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;color:white;">${i+1}</div>
        <span style="font-size:12px;color:#444;">${esc(wp.title)}</span>
      </div>`;
    }).join("")}
  </div>
</div>

<!-- Stops -->
${stopsHtml}

<!-- Footer -->
<div style="text-align:center;padding:28px 32px 40px;background:white;">
  <div style="font-size:20px;color:#E84855;margin-bottom:8px;">✦</div>
  <div style="font-size:13px;color:#999;font-family:sans-serif;">Made with Lumora · ${date}</div>
  <div style="font-size:12px;color:#CCC;margin-top:4px;font-family:sans-serif;">Created by ${esc(tour.creatorName)} · Map data © OpenStreetMap contributors</div>
</div>

</body>
</html>`;
}
