import type { Waypoint } from "@workspace/api-client-react";
import { getMediaServingUrl } from "./uploadMedia";

type AttEntry = { url: string; type: "photo" | "audio" | "video" };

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

function getEffectiveAttachments(wp: Waypoint): AttEntry[] {
  if (wp.mediaAttachments && wp.mediaAttachments.length > 0) {
    return wp.mediaAttachments.map((a) => ({
      url: a.url,
      type: a.type as "photo" | "audio" | "video",
    }));
  }
  if (wp.mediaUrl && wp.mediaType) {
    return [{ url: wp.mediaUrl, type: wp.mediaType as "photo" | "audio" | "video" }];
  }
  return [];
}

const STOP_COLORS = [
  "#34C759",
  "#007AFF",
  "#FF9F1C",
  "#AF52DE",
  "#FF3B30",
  "#5AC8FA",
  "#FF6B6B",
  "#4ECDC4",
];

function dotColor(index: number, total: number): string {
  if (index === 0) return "#34C759";
  if (index === total - 1) return "#E84855";
  return STOP_COLORS[index % STOP_COLORS.length] ?? "#007AFF";
}

function generateMapSvg(
  waypoints: Waypoint[],
  routeCoords: Array<{ lat: number; lng: number }>
): string {
  if (waypoints.length === 0) return "";

  const allLats = [
    ...waypoints.map((w) => w.latitude),
    ...routeCoords.map((c) => c.lat),
  ];
  const allLngs = [
    ...waypoints.map((w) => w.longitude),
    ...routeCoords.map((c) => c.lng),
  ];
  if (allLats.length === 0) return "";

  const minLat = Math.min(...allLats);
  const maxLat = Math.max(...allLats);
  const minLng = Math.min(...allLngs);
  const maxLng = Math.max(...allLngs);

  const W = 400,
    H = 260,
    PAD = 44;
  const rngL = maxLng - minLng || 0.001;
  const rngA = maxLat - minLat || 0.001;

  const sx = (lng: number) =>
    PAD + ((lng - minLng) / rngL) * (W - 2 * PAD);
  const sy = (lat: number) =>
    PAD + ((maxLat - lat) / rngA) * (H - 2 * PAD);

  const trailPath =
    routeCoords.length > 1
      ? routeCoords
          .map(
            (c, i) =>
              `${i === 0 ? "M" : "L"}${sx(c.lng).toFixed(1)},${sy(c.lat).toFixed(1)}`
          )
          .join(" ")
      : "";

  const wpPath = waypoints
    .map(
      (w, i) =>
        `${i === 0 ? "M" : "L"}${sx(w.longitude).toFixed(1)},${sy(w.latitude).toFixed(1)}`
    )
    .join(" ");

  const dots = waypoints
    .map((w, i) => {
      const cx = sx(w.longitude).toFixed(1);
      const cy = sy(w.latitude).toFixed(1);
      const fill = dotColor(i, waypoints.length);
      return `<circle cx="${cx}" cy="${cy}" r="10" fill="${fill}" stroke="white" stroke-width="2.5"/>
      <text x="${cx}" y="${(parseFloat(cy) + 4).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="white">${i + 1}</text>`;
    })
    .join("");

  const hLines = Array.from({ length: 4 }, (_, i) => {
    const y = (PAD + ((i + 1) * (H - 2 * PAD)) / 5).toFixed(1);
    return `<line x1="${PAD}" y1="${y}" x2="${W - PAD}" y2="${y}" stroke="#D8ECC0" stroke-width="1"/>`;
  }).join("");
  const vLines = Array.from({ length: 5 }, (_, i) => {
    const x = (PAD + ((i + 1) * (W - 2 * PAD)) / 6).toFixed(1);
    return `<line x1="${x}" y1="${PAD}" x2="${x}" y2="${H - PAD}" stroke="#D8ECC0" stroke-width="1"/>`;
  }).join("");

  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${W}" height="${H}" fill="#EEF7E0" rx="0"/>
  ${hLines}${vLines}
  ${trailPath ? `<path d="${trailPath}" fill="none" stroke="#E84855" stroke-width="2.5" stroke-linecap="round" opacity="0.45"/>` : ""}
  <path d="${wpPath}" fill="none" stroke="#E84855" stroke-width="2.5" stroke-dasharray="10,6" stroke-linecap="round"/>
  ${dots}
  <text x="${W / 2}" y="${H - 9}" text-anchor="middle" font-size="11" fill="#8E8E93" font-family="sans-serif">Route</text>
</svg>`;
}

function stopCard(wp: Waypoint, index: number, total: number): string {
  const color = dotColor(index, total);
  const attachments = getEffectiveAttachments(wp);

  const mediaHtml = attachments
    .map((att) => {
      if (att.type === "photo") {
        return `<img src="${getMediaServingUrl(att.url)}" style="width:100%;border-radius:10px;margin-top:14px;max-height:240px;object-fit:cover;" />`;
      }
      if (att.type === "audio") {
        return `<div style="margin-top:12px;padding:10px 14px;background:#F2F2F7;border-radius:8px;font-size:13px;color:#636366;">🎵 Audio message attached</div>`;
      }
      if (att.type === "video") {
        return `<div style="margin-top:12px;padding:10px 14px;background:#F2F2F7;border-radius:8px;font-size:13px;color:#636366;">🎬 Video attached</div>`;
      }
      return "";
    })
    .join("");

  return `<div style="background:white;border-radius:16px;margin-bottom:16px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,0.07);page-break-inside:avoid;">
  <div style="padding:16px 20px 12px;border-bottom:1px solid #FFF0EE;display:flex;align-items:center;gap:12px;">
    <div style="width:30px;height:30px;border-radius:50%;background:${color};display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:12px;font-weight:700;color:white;text-align:center;line-height:30px;">${index + 1}</div>
    <div>
      <div style="font-size:10px;color:#8E8E93;letter-spacing:0.8px;text-transform:uppercase;font-weight:600;margin-bottom:2px;">Stop ${index + 1}</div>
      <div style="font-size:17px;font-weight:700;color:#1C1C1E;">${esc(wp.title)}</div>
    </div>
  </div>
  <div style="padding:16px 20px;">
    <p style="font-size:15px;line-height:1.65;color:#1C1C1E;margin:0;">${esc(wp.message || "")}</p>
    ${mediaHtml}
  </div>
</div>`;
}

export function generateMemoirHtml(params: {
  tour: { title: string; creatorName: string };
  waypoints: Waypoint[];
  routeCoords: Array<{ lat: number; lng: number }>;
  totalDistanceMeters: number;
}): string {
  const { tour, waypoints, routeCoords, totalDistanceMeters } = params;
  const date = formatDate(new Date());
  const mapSvg = generateMapSvg(waypoints, routeCoords);
  const stops = waypoints
    .map((wp, i) => stopCard(wp, i, waypoints.length))
    .join("");

  const photoCount = waypoints.reduce((acc, w) => {
    return acc + getEffectiveAttachments(w).filter((a) => a.type === "photo").length;
  }, 0);

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<style>
*{box-sizing:border-box;margin:0;padding:0;}
body{font-family:-apple-system,'Helvetica Neue',sans-serif;background:#FFF9F8;color:#1C1C1E;}
.cover{background:linear-gradient(135deg,#E84855 0%,#FF9F1C 100%);color:white;padding:52px 32px 40px;text-align:center;}
.cover-heart{font-size:36px;margin-bottom:14px;}
.cover-eyebrow{font-size:11px;letter-spacing:3px;text-transform:uppercase;opacity:0.75;font-weight:600;margin-bottom:10px;}
.cover-title{font-size:34px;font-weight:700;line-height:1.2;margin-bottom:12px;}
.cover-from{font-size:16px;opacity:0.9;margin-bottom:6px;}
.cover-date{font-size:12px;opacity:0.65;}
.stats{display:flex;background:white;border-bottom:1px solid #F0E0DE;}
.stat{flex:1;text-align:center;padding:20px 12px;}
.stat+.stat{border-left:1px solid #F0E0DE;}
.stat-num{font-size:24px;font-weight:700;color:#E84855;}
.stat-lbl{font-size:10px;color:#8E8E93;margin-top:4px;font-weight:500;letter-spacing:0.5px;text-transform:uppercase;}
.sec{padding:22px 16px 10px;}
.sec-title{font-size:10px;letter-spacing:1.5px;text-transform:uppercase;color:#8E8E93;font-weight:600;margin-bottom:12px;}
.map-wrap{margin:0 16px 4px;border-radius:16px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,0.07);}
.map-wrap svg{display:block;width:100%;}
.stops{padding:0 16px 32px;}
.footer{text-align:center;padding:20px 32px 36px;color:#8E8E93;font-size:11px;}
</style>
</head>
<body>
<div class="cover">
  <div class="cover-heart">❤️</div>
  <div class="cover-eyebrow">TourLove Memoir</div>
  <div class="cover-title">${esc(tour.title)}</div>
  <div class="cover-from">A journey crafted by ${esc(tour.creatorName)}</div>
  <div class="cover-date">${date}</div>
</div>

<div class="stats">
  <div class="stat"><div class="stat-num">${waypoints.length}</div><div class="stat-lbl">Stops</div></div>
  <div class="stat"><div class="stat-num">${formatDistance(totalDistanceMeters)}</div><div class="stat-lbl">Walked</div></div>
  <div class="stat"><div class="stat-num">${photoCount}</div><div class="stat-lbl">Photos</div></div>
</div>

${mapSvg ? `<div class="sec"><div class="sec-title">Your Route</div></div><div class="map-wrap">${mapSvg}</div>` : ""}

<div class="sec"><div class="sec-title">Memories</div></div>
<div class="stops">${stops}</div>

<div class="footer">Made with ♥ &nbsp;·&nbsp; TourLove &nbsp;·&nbsp; ${date}</div>
</body>
</html>`;
}
