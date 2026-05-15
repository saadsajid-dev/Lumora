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
  if (wps.length === 0) {
    return `<div style="height:180px;background:#1a1a1a;border-radius:14px;display:flex;align-items:center;justify-content:center;">
      <span style="color:#555;font-size:14px;font-family:sans-serif;">No locations</span></div>`;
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
  const scale = Math.min(390 / canvasW, 220 / canvasH, 1);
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

  const COLORS = ["#34C759", "#E84855", "#FF9F1C", "#007AFF", "#AF52DE", "#FF3B30"];
  let svg = "";
  if (wps.length > 1) {
    const pts = wps.map((w) => { const p = px(w.lat, w.lng); return `${p.x.toFixed(1)},${p.y.toFixed(1)}`; }).join(" ");
    svg += `<polyline points="${pts}" fill="none" stroke="#E84855" stroke-width="${Math.max(2, 3 * scale).toFixed(1)}" stroke-dasharray="${Math.max(6, 10 * scale).toFixed(1)},${Math.max(3, 5 * scale).toFixed(1)}" stroke-linecap="round" opacity="0.9"/>`;
  }
  for (let i = 0; i < wps.length; i++) {
    const { x, y } = px(wps[i].lat, wps[i].lng);
    const c = COLORS[i % COLORS.length];
    const r = Math.max(9, Math.round(14 * Math.min(scale, 1)));
    const fs = Math.max(8, Math.round(11 * Math.min(scale, 1)));
    svg += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${c}" stroke="white" stroke-width="2.5"/>`;
    svg += `<text x="${x.toFixed(1)}" y="${(y + fs * 0.38).toFixed(1)}" text-anchor="middle" font-size="${fs}" font-weight="bold" fill="white" font-family="Arial,sans-serif">${esc(wps[i].label)}</text>`;
  }

  return `<div style="position:relative;width:${dispW}px;height:${dispH}px;border-radius:14px;overflow:hidden;">
${tiles}
<svg style="position:absolute;left:0;top:0;width:${dispW}px;height:${dispH}px;" xmlns="http://www.w3.org/2000/svg">${svg}</svg>
<div style="position:absolute;bottom:4px;right:6px;font-size:8px;color:#555;background:rgba(255,255,255,0.85);padding:2px 5px;border-radius:3px;font-family:sans-serif;">© OpenStreetMap</div>
</div>`;
}

// ─── Image collage ─────────────────────────────────────────────────────────
function renderImageCollage(urls: string[]): string {
  if (urls.length === 0) return "";
  if (urls.length === 1) {
    return `<img src="${esc(urls[0])}" style="width:100%;max-height:400px;object-fit:cover;display:block;"/>`;
  }
  if (urls.length === 2) {
    return `<div style="display:flex;gap:3px;">
  <img src="${esc(urls[0])}" style="flex:1;height:210px;object-fit:cover;"/>
  <img src="${esc(urls[1])}" style="flex:1;height:210px;object-fit:cover;"/>
</div>`;
  }
  if (urls.length === 3) {
    return `<div>
  <img src="${esc(urls[0])}" style="width:100%;height:220px;object-fit:cover;display:block;margin-bottom:3px;"/>
  <div style="display:flex;gap:3px;">
    <img src="${esc(urls[1])}" style="flex:1;height:160px;object-fit:cover;"/>
    <img src="${esc(urls[2])}" style="flex:1;height:160px;object-fit:cover;"/>
  </div>
</div>`;
  }
  // 4+ → 2×2 grid + overflow indicator
  const shown = urls.slice(0, 4);
  const extra = urls.length - 4;
  return `<div style="display:grid;grid-template-columns:1fr 1fr;gap:3px;position:relative;">
  ${shown.map((u, i) => {
    if (i === 3 && extra > 0) {
      return `<div style="position:relative;">
        <img src="${esc(u)}" style="width:100%;height:170px;object-fit:cover;display:block;"/>
        <div style="position:absolute;inset:0;background:rgba(0,0,0,0.55);display:flex;align-items:center;justify-content:center;">
          <span style="color:white;font-size:22px;font-weight:700;font-family:sans-serif;">+${extra}</span>
        </div>
      </div>`;
    }
    return `<img src="${esc(u)}" style="width:100%;height:170px;object-fit:cover;"/>`;
  }).join("")}
</div>`;
}

// ─── Block group rendering ─────────────────────────────────────────────────
function renderBlockGroup(
  group: { kind: string; blocks?: LocalBlock[]; block?: LocalBlock },
  creatorName: string,
  isLast: boolean
): string {
  if (group.kind === "text" && group.blocks) {
    const texts = group.blocks.filter((b) => b.text);
    if (texts.length === 0) return "";
    return `<div style="padding:28px 36px ${isLast ? "0" : "0"};">
  <div style="position:relative;padding-left:18px;border-left:2px solid rgba(232,72,85,0.5);">
    ${texts.map((b, i) => `
      ${i > 0 ? '<div style="height:16px;"></div>' : ""}
      <div style="font-size:17px;line-height:1.8;color:rgba(255,255,255,0.88);font-family:Georgia,serif;font-style:italic;white-space:pre-wrap;">${esc(b.text ?? "")}</div>
    `).join("")}
    <div style="margin-top:16px;font-size:13px;color:rgba(255,255,255,0.35);font-family:sans-serif;">— ${esc(creatorName)}</div>
  </div>
</div>`;
  }

  if (group.kind === "imageCollage" && group.blocks) {
    const urls = group.blocks.filter((b) => b.url).map((b) => getMediaServingUrl(b.url!));
    if (urls.length === 0) return "";
    return `<div style="margin:8px 0;">${renderImageCollage(urls)}</div>`;
  }

  if (group.kind === "audio") {
    return `<div style="margin:8px 36px;">
  <div style="background:rgba(232,72,85,0.12);border:1px solid rgba(232,72,85,0.25);border-radius:14px;padding:16px 20px;display:flex;align-items:center;gap:14px;">
    <div style="width:44px;height:44px;border-radius:22px;background:#E84855;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
      <span style="color:white;font-size:18px;">▶</span>
    </div>
    <div>
      <div style="font-size:15px;font-weight:600;color:#E84855;font-family:sans-serif;">Voice memory</div>
      <div style="font-size:12px;color:rgba(255,255,255,0.4);margin-top:3px;font-family:sans-serif;">Audio recording</div>
    </div>
  </div>
</div>`;
  }

  if (group.kind === "video") {
    return `<div style="margin:8px 36px;">
  <div style="background:rgba(74,127,255,0.12);border:1px solid rgba(74,127,255,0.25);border-radius:14px;padding:16px 20px;display:flex;align-items:center;gap:14px;">
    <div style="width:44px;height:44px;border-radius:22px;background:#4A7FFF;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
      <span style="color:white;font-size:18px;">▶</span>
    </div>
    <div>
      <div style="font-size:15px;font-weight:600;color:#4A7FFF;font-family:sans-serif;">Video memory</div>
      <div style="font-size:12px;color:rgba(255,255,255,0.4);margin-top:3px;font-family:sans-serif;">Video clip</div>
    </div>
  </div>
</div>`;
  }

  return "";
}

// ─── Build block groups from a flat list ──────────────────────────────────
function buildGroups(
  blocks: LocalBlock[]
): Array<{ kind: string; blocks?: LocalBlock[]; block?: LocalBlock }> {
  const result: Array<{ kind: string; blocks?: LocalBlock[]; block?: LocalBlock }> = [];
  let i = 0;
  while (i < blocks.length) {
    const b = blocks[i];
    if (b.type === "image") {
      const imgs = [b];
      while (i + 1 < blocks.length && blocks[i + 1].type === "image") { i++; imgs.push(blocks[i]); }
      result.push({ kind: "imageCollage", blocks: imgs });
    } else if (b.type === "text") {
      const txts = [b];
      while (i + 1 < blocks.length && blocks[i + 1].type === "text") { i++; txts.push(blocks[i]); }
      result.push({ kind: "text", blocks: txts });
    } else {
      result.push({ kind: b.type, block: b });
    }
    i++;
  }
  return result;
}

// ─── Stop section ──────────────────────────────────────────────────────────
function buildStop(wp: Waypoint, index: number, total: number, creatorName: string): string {
  const blocks = getEffectiveBlocks(wp);
  const groups = buildGroups(blocks);
  const ACCENT = index === 0 ? "#34C759" : index === total - 1 ? "#E84855" : "#FF9F1C";

  const groupsHtml = groups
    .map((g, gi) => renderBlockGroup(g, creatorName, gi === groups.length - 1))
    .join('<div style="height:20px;"></div>');

  return `<div style="background:#111;border-top:1px solid rgba(255,255,255,0.06);">
  <!-- Stop header -->
  <div style="padding:40px 36px 28px;background:linear-gradient(180deg,rgba(30,10,15,0.8) 0%,transparent 100%);">
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px;">
      <div style="width:32px;height:32px;border-radius:50%;background:${ACCENT};display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:13px;font-weight:700;color:white;text-align:center;line-height:32px;font-family:sans-serif;">${index + 1}</div>
      <div style="font-size:10px;color:${ACCENT};letter-spacing:2.5px;text-transform:uppercase;font-weight:700;font-family:sans-serif;">Memory ${index + 1} of ${total}</div>
    </div>
    <div style="font-size:32px;font-weight:700;color:white;line-height:1.15;letter-spacing:-0.5px;font-family:Georgia,serif;">${esc(wp.title)}</div>
    <div style="height:2px;background:linear-gradient(90deg,${ACCENT} 0%,transparent 100%);margin-top:16px;border-radius:1px;"></div>
  </div>

  <!-- Content -->
  <div style="padding-bottom:40px;">
    ${groupsHtml || `<div style="padding:0 36px;font-size:16px;color:rgba(255,255,255,0.3);font-style:italic;font-family:Georgia,serif;">A quiet moment.</div>`}
    <div style="margin-top:20px;padding:0 36px;font-size:11px;color:rgba(255,255,255,0.18);font-family:sans-serif;letter-spacing:0.5px;">
      ${wp.latitude.toFixed(5)}°N ${wp.longitude.toFixed(5)}°E
    </div>
  </div>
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
  const mapHtml = buildOsmMap(mapPoints);
  const stopsHtml = waypoints
    .map((wp, i) => buildStop(wp, i, waypoints.length, tour.creatorName))
    .join("");

  const totalBlocks = waypoints.reduce((a, wp) => a + getEffectiveBlocks(wp).length, 0);
  const imageCount = waypoints.reduce(
    (a, wp) => a + getEffectiveBlocks(wp).filter((b) => b.type === "image").length,
    0
  );

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: Georgia, 'Times New Roman', serif; background: #0D0D0D; color: white; max-width: 430px; margin: 0 auto; }
</style>
</head>
<body>

<!-- ── Cover (9:16) ── -->
<div style="min-height:763px;background:linear-gradient(160deg,#1A0508 0%,#2D0F1A 35%,#5D1020 65%,#E84855 85%,#FF9F1C 100%);padding:64px 36px 56px;display:flex;flex-direction:column;justify-content:flex-end;position:relative;overflow:hidden;">
  <!-- Radial glow -->
  <div style="position:absolute;top:-80px;right:-80px;width:320px;height:320px;background:radial-gradient(circle,rgba(255,159,28,0.25) 0%,transparent 70%);pointer-events:none;"></div>
  <div style="position:absolute;bottom:80px;left:-40px;width:200px;height:200px;background:radial-gradient(circle,rgba(232,72,85,0.3) 0%,transparent 70%);pointer-events:none;"></div>

  <div style="position:relative;">
    <div style="font-size:11px;letter-spacing:3.5px;text-transform:uppercase;color:rgba(255,255,255,0.45);font-family:sans-serif;margin-bottom:14px;">✦ Lumora Memory</div>
    <div style="font-size:52px;font-weight:900;color:white;line-height:1.05;letter-spacing:-2px;margin-bottom:18px;">${esc(tour.title)}</div>
    <div style="font-size:16px;color:rgba(255,255,255,0.7);font-family:sans-serif;margin-bottom:6px;">A story from ${esc(tour.creatorName)}</div>
    <div style="font-size:13px;color:rgba(255,255,255,0.35);font-family:sans-serif;">${date}</div>

    <!-- Stats row -->
    <div style="margin-top:44px;display:flex;gap:32px;">
      <div>
        <div style="font-size:36px;font-weight:700;color:white;line-height:1;font-family:sans-serif;">${waypoints.length}</div>
        <div style="font-size:10px;color:rgba(255,255,255,0.45);letter-spacing:2px;text-transform:uppercase;font-family:sans-serif;margin-top:4px;">Places</div>
      </div>
      <div>
        <div style="font-size:36px;font-weight:700;color:white;line-height:1;font-family:sans-serif;">${totalBlocks}</div>
        <div style="font-size:10px;color:rgba(255,255,255,0.45);letter-spacing:2px;text-transform:uppercase;font-family:sans-serif;margin-top:4px;">Memories</div>
      </div>
      ${imageCount > 0 ? `<div>
        <div style="font-size:36px;font-weight:700;color:white;line-height:1;font-family:sans-serif;">${imageCount}</div>
        <div style="font-size:10px;color:rgba(255,255,255,0.45);letter-spacing:2px;text-transform:uppercase;font-family:sans-serif;margin-top:4px;">Photos</div>
      </div>` : ""}
      ${totalDistanceMeters > 0 ? `<div>
        <div style="font-size:36px;font-weight:700;color:white;line-height:1;font-family:sans-serif;">${formatDistance(totalDistanceMeters)}</div>
        <div style="font-size:10px;color:rgba(255,255,255,0.45);letter-spacing:2px;text-transform:uppercase;font-family:sans-serif;margin-top:4px;">Explored</div>
      </div>` : ""}
    </div>
  </div>
</div>

<!-- ── Route map ── -->
<div style="background:#0D0D0D;padding:40px 36px;">
  <div style="font-size:10px;letter-spacing:3px;text-transform:uppercase;color:rgba(255,255,255,0.3);font-family:sans-serif;margin-bottom:16px;">Your Route</div>
  <div style="display:flex;justify-content:center;">
    ${mapHtml}
  </div>
  <!-- Location index -->
  <div style="margin-top:20px;display:flex;flex-wrap:wrap;gap:8px;">
    ${waypoints.map((wp, i) => {
      const c = i === 0 ? "#34C759" : i === waypoints.length - 1 ? "#E84855" : "#FF9F1C";
      return `<div style="display:flex;align-items:center;gap:7px;background:rgba(255,255,255,0.05);border-radius:20px;padding:5px 12px 5px 6px;">
        <div style="width:20px;height:20px;border-radius:50%;background:${c};display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;color:white;font-family:sans-serif;">${i + 1}</div>
        <span style="font-size:13px;color:rgba(255,255,255,0.65);font-family:sans-serif;">${esc(wp.title)}</span>
      </div>`;
    }).join("")}
  </div>
</div>

<!-- ── Stops ── -->
${stopsHtml}

<!-- ── Footer ── -->
<div style="background:#0D0D0D;padding:48px 36px 64px;text-align:center;border-top:1px solid rgba(255,255,255,0.05);">
  <div style="font-size:22px;color:#E84855;margin-bottom:12px;">✦</div>
  <div style="font-size:15px;color:rgba(255,255,255,0.4);font-family:sans-serif;">Lumora</div>
  <div style="font-size:12px;color:rgba(255,255,255,0.2);margin-top:6px;font-family:sans-serif;">${date}</div>
  <div style="font-size:11px;color:rgba(255,255,255,0.15);margin-top:4px;font-family:sans-serif;">Map data © OpenStreetMap contributors</div>
</div>

</body>
</html>`;
}
