import {
  Caveat_400Regular,
  Caveat_700Bold,
} from "@expo-google-fonts/caveat";
import { LinearGradient } from "expo-linear-gradient";
import React, { forwardRef } from "react";
import {
  Image,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { Waypoint } from "@workspace/api-client-react";
import { getMediaServingUrl } from "@/utils/uploadMedia";
import { getEffectiveBlocks, formatDistance } from "@/utils/memoir";

void Caveat_400Regular;
void Caveat_700Bold;

// ─── Types ──────────────────────────────────────────────────────────────────
interface Props {
  tour: { title: string; creatorName: string };
  waypoints: Waypoint[];
  totalDistanceMeters: number;
}

// ─── Design tokens ──────────────────────────────────────────────────────────
const STOP_ACCENTS = ["#2D6E4E", "#E84855", "#FF9F1C", "#7B61FF", "#0084C8"];
const TAPE_COLORS = [
  "rgba(255,230,50,0.72)",
  "rgba(255,183,77,0.65)",
  "rgba(150,200,100,0.65)",
  "rgba(130,195,245,0.65)",
  "rgba(240,100,145,0.60)",
];
const PHOTO_TILTS = [-3.5, 2.8, -1.5, 3.2, -2.1, 1.8, -4.0, 2.3];

function stopAccent(i: number) { return STOP_ACCENTS[i % STOP_ACCENTS.length]; }
function tapeColor(i: number) { return TAPE_COLORS[i % TAPE_COLORS.length]; }
function photoTilt(i: number) { return PHOTO_TILTS[i % PHOTO_TILTS.length]; }

function formatDate(date: Date): string {
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

// ─── Polaroid photo ──────────────────────────────────────────────────────────
function Polaroid({
  uri,
  caption,
  tiltDeg,
  tapeIdx,
  size = 160,
}: {
  uri: string;
  caption?: string;
  tiltDeg: number;
  tapeIdx: number;
  size?: number;
}) {
  const tc = tapeColor(tapeIdx);
  const tapeRot = tapeIdx % 2 === 0 ? "-3deg" : "2deg";

  return (
    <View
      style={[
        styles.polaroid,
        {
          transform: [{ rotate: `${tiltDeg}deg` }],
          paddingBottom: caption ? 28 : 18,
        },
      ]}
    >
      {/* Tape strip */}
      <View
        style={[
          styles.tape,
          {
            backgroundColor: tc,
            transform: [{ rotate: tapeRot }],
          },
        ]}
      />
      {/* Photo */}
      <Image
        source={{ uri }}
        style={{ width: size, height: size }}
        resizeMode="cover"
      />
      {/* Caption */}
      {caption ? (
        <Text style={[styles.polaroidCaption, { maxWidth: size }]} numberOfLines={2}>
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

// ─── Journey connector ───────────────────────────────────────────────────────
function Connector({ accent }: { accent: string }) {
  return (
    <View style={[styles.connector]}>
      {[0, 1, 2, 3, 4].map((i) => (
        <View
          key={i}
          style={[styles.connectorDot, { backgroundColor: accent }]}
        />
      ))}
      <Text style={[styles.connectorArrow, { color: accent }]}>↓</Text>
    </View>
  );
}

// ─── Individual stop ─────────────────────────────────────────────────────────
function ScrapbookStop({
  wp,
  index,
  total,
  creatorName,
}: {
  wp: Waypoint;
  index: number;
  total: number;
  creatorName: string;
}) {
  const blocks = getEffectiveBlocks(wp);
  const imageBlocks = blocks.filter((b) => b.type === "image" && b.url);
  const textBlocks = blocks.filter((b) => b.type === "text" && b.text);
  const hasAudio = blocks.some((b) => b.type === "audio");
  const accent = stopAccent(index);
  const tc = tapeColor(index);

  // Which text blocks to show (first one is used as polaroid caption if 1 photo)
  const textStart = imageBlocks.length === 1 && textBlocks.length > 0 ? 1 : 0;
  const bodyText = textBlocks.slice(textStart);

  // Photo layout
  let photosNode: React.ReactNode = null;
  if (imageBlocks.length === 1) {
    photosNode = (
      <View style={styles.photosCenter}>
        <Polaroid
          uri={getMediaServingUrl(imageBlocks[0].url!)}
          caption={textBlocks[0]?.text?.slice(0, 55)}
          tiltDeg={photoTilt(0)}
          tapeIdx={index}
          size={200}
        />
      </View>
    );
  } else if (imageBlocks.length === 2) {
    photosNode = (
      <View style={styles.photosRow}>
        <Polaroid
          uri={getMediaServingUrl(imageBlocks[0].url!)}
          tiltDeg={photoTilt(0)}
          tapeIdx={index}
          size={152}
        />
        <Polaroid
          uri={getMediaServingUrl(imageBlocks[1].url!)}
          tiltDeg={photoTilt(1)}
          tapeIdx={index + 1}
          size={152}
        />
      </View>
    );
  } else if (imageBlocks.length >= 3) {
    const shown = imageBlocks.slice(0, 4);
    const extra = imageBlocks.length - 4;
    photosNode = (
      <View>
        <View style={styles.photosRow}>
          {shown.slice(0, 2).map((b, pi) => (
            <Polaroid
              key={b.id}
              uri={getMediaServingUrl(b.url!)}
              tiltDeg={photoTilt(pi)}
              tapeIdx={index + pi}
              size={140}
            />
          ))}
        </View>
        <View style={styles.photosRow}>
          {shown.slice(2, 4).map((b, pi) => (
            <Polaroid
              key={b.id}
              uri={getMediaServingUrl(b.url!)}
              tiltDeg={photoTilt(pi + 2)}
              tapeIdx={index + pi + 2}
              size={140}
            />
          ))}
          {extra > 0 && (
            <View style={styles.extraBadge}>
              <Text style={styles.extraBadgeText}>+{extra}</Text>
            </View>
          )}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.stopSection}>
      {/* Accent stripe */}
      <View style={[styles.accentStripe, { backgroundColor: accent }]} />

      {/* Header */}
      <View style={styles.stopHeader}>
        <View style={[styles.stopBadge, { backgroundColor: accent }]}>
          <Text style={styles.stopBadgeText}>{index + 1}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.stopEyebrow, { color: accent }]}>
            Memory {index + 1} of {total}
          </Text>
          <Text style={styles.stopTitle} numberOfLines={3}>
            {wp.title}
          </Text>
        </View>
      </View>

      {/* Tape decoration on section */}
      <View
        style={[
          styles.sectionTape,
          {
            backgroundColor: tc,
            left: index % 2 === 0 ? 40 : undefined,
            right: index % 2 !== 0 ? 40 : undefined,
            transform: [{ rotate: index % 2 === 0 ? "-2deg" : "3deg" }],
          },
        ]}
      />

      {/* Photos */}
      {photosNode}

      {/* Text */}
      {bodyText.map((b, i) => (
        <Text
          key={b.id}
          style={[
            styles.journalText,
            i === 0 ? styles.journalTextFirst : styles.journalTextBody,
          ]}
        >
          {b.text}
        </Text>
      ))}

      {/* Audio indicator */}
      {hasAudio && (
        <View style={[styles.audioPill, { borderLeftColor: accent }]}>
          <Text style={styles.audioPillIcon}>🎙</Text>
          <Text style={[styles.audioPillText, { color: accent }]}>
            voice memory
          </Text>
        </View>
      )}

      {/* Coords */}
      <Text style={styles.coords}>
        {wp.latitude.toFixed(5)}°N  {wp.longitude.toFixed(5)}°E
      </Text>

      {/* Connector to next stop */}
      {index < total - 1 && <Connector accent={accent} />}
    </View>
  );
}

// ─── Main exported component ─────────────────────────────────────────────────
export const ScrapbookMemoir = forwardRef<View, Props>(function ScrapbookMemoir(
  { tour, waypoints, totalDistanceMeters },
  ref
) {
  const date = formatDate(new Date());
  const imageCount = waypoints.reduce(
    (a, wp) => a + getEffectiveBlocks(wp).filter((b) => b.type === "image").length,
    0
  );

  return (
    <View ref={ref} collapsable={false} style={styles.canvas}>
      {/* ── Cinematic cover ── */}
      <LinearGradient
        colors={["#1A0508", "#2D0F1A", "#6B1830", "#E84855", "#FF9F1C"]}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={styles.cover}
      >
        {/* Decorative tape strips */}
        <View style={[styles.coverTape1, { backgroundColor: "rgba(255,235,59,0.35)" }]} />
        <View style={[styles.coverTape2, { backgroundColor: "rgba(255,183,77,0.30)" }]} />

        <View style={styles.coverContent}>
          <Text style={styles.coverLumora}>✦  L U M O R A</Text>
          <Text style={styles.coverTitle}>{tour.title}</Text>
          <Text style={styles.coverBy}>by {tour.creatorName}</Text>
          <Text style={styles.coverDate}>{date}</Text>

          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={styles.statNum}>{waypoints.length}</Text>
              <Text style={styles.statLabel}>places</Text>
            </View>
            {imageCount > 0 && (
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{imageCount}</Text>
                <Text style={styles.statLabel}>photos</Text>
              </View>
            )}
            {totalDistanceMeters > 0 && (
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{formatDistance(totalDistanceMeters)}</Text>
                <Text style={styles.statLabel}>explored</Text>
              </View>
            )}
          </View>
        </View>
      </LinearGradient>

      {/* ── Route map section ── */}
      <View style={styles.routeSection}>
        <Text style={styles.routeLabel}>✈  The Route</Text>
        <View style={styles.routePills}>
          {waypoints.map((wp, i) => (
            <View key={wp.id} style={styles.routePill}>
              <View style={[styles.routePillNum, { backgroundColor: stopAccent(i) }]}>
                <Text style={styles.routePillNumText}>{i + 1}</Text>
              </View>
              <Text style={styles.routePillLabel} numberOfLines={1}>
                {wp.title}
              </Text>
            </View>
          ))}
        </View>
      </View>

      {/* Divider */}
      <View style={styles.sectionDivider} />

      {/* ── Memory stops ── */}
      {waypoints.map((wp, i) => (
        <ScrapbookStop
          key={wp.id}
          wp={wp}
          index={i}
          total={waypoints.length}
          creatorName={tour.creatorName}
        />
      ))}

      {/* ── Closing ── */}
      <View style={styles.footer}>
        <Text style={styles.footerStar}>✦</Text>
        <Text style={styles.footerTitle}>The End</Text>
        <Text style={styles.footerSub}>A memory crafted with love{"\n"}by {tour.creatorName}</Text>
        <Text style={styles.footerCredit}>Made with Lumora</Text>
      </View>
    </View>
  );
});

// ─── Styles ──────────────────────────────────────────────────────────────────
const CANVAS_W = 390;
const PAPER = "#FFFDF5";
const INK = "#2C1810";

const styles = StyleSheet.create({
  canvas: {
    width: CANVAS_W,
    backgroundColor: PAPER,
  },

  // Cover
  cover: {
    minHeight: 580,
    paddingHorizontal: 30,
    paddingTop: 56,
    paddingBottom: 52,
    justifyContent: "flex-end",
    overflow: "hidden",
  },
  coverTape1: {
    position: "absolute",
    top: 22,
    left: -12,
    width: 88,
    height: 15,
    borderRadius: 2,
    transform: [{ rotate: "42deg" }],
  },
  coverTape2: {
    position: "absolute",
    top: 46,
    right: 12,
    width: 62,
    height: 12,
    borderRadius: 2,
    transform: [{ rotate: "-11deg" }],
  },
  coverContent: { gap: 6 },
  coverLumora: {
    fontFamily: "Caveat_400Regular",
    fontSize: 13,
    letterSpacing: 4,
    color: "rgba(255,255,255,0.45)",
    marginBottom: 8,
  },
  coverTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 42,
    color: "#fff",
    lineHeight: 46,
    letterSpacing: -1,
    marginBottom: 10,
  },
  coverBy: {
    fontFamily: "Caveat_400Regular",
    fontSize: 22,
    color: "rgba(255,255,255,0.78)",
  },
  coverDate: {
    fontFamily: "Caveat_400Regular",
    fontSize: 15,
    color: "rgba(255,255,255,0.38)",
    marginBottom: 4,
  },
  statsRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 36,
    flexWrap: "wrap",
  },
  statBox: {
    backgroundColor: "rgba(255,255,255,0.13)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    borderRadius: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  statNum: {
    fontFamily: "Caveat_700Bold",
    fontSize: 32,
    color: "#fff",
    lineHeight: 36,
  },
  statLabel: {
    fontFamily: "Caveat_400Regular",
    fontSize: 13,
    color: "rgba(255,255,255,0.5)",
  },

  // Route section
  routeSection: {
    backgroundColor: PAPER,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 16,
  },
  routeLabel: {
    fontFamily: "Caveat_700Bold",
    fontSize: 26,
    color: "#5C4033",
    marginBottom: 14,
  },
  routePills: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  routePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#fff",
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
    paddingLeft: 5,
    shadowColor: "#000",
    shadowOpacity: 0.07,
    shadowRadius: 6,
    shadowOffset: { width: 1, height: 2 },
    elevation: 2,
  },
  routePillNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  routePillNumText: {
    fontFamily: "Caveat_700Bold",
    fontSize: 13,
    color: "#fff",
  },
  routePillLabel: {
    fontFamily: "Caveat_400Regular",
    fontSize: 16,
    color: "#5C4033",
    maxWidth: 140,
  },
  sectionDivider: {
    height: 2,
    marginHorizontal: 24,
    borderTopWidth: 2,
    borderStyle: "dashed",
    borderColor: "rgba(0,0,0,0.08)",
    marginBottom: 0,
  },

  // Stop section
  stopSection: {
    backgroundColor: PAPER,
    overflow: "visible",
    paddingBottom: 16,
  },
  accentStripe: { height: 4 },
  stopHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 4,
  },
  stopBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  stopBadgeText: {
    fontFamily: "Caveat_700Bold",
    fontSize: 18,
    color: "#fff",
  },
  stopEyebrow: {
    fontFamily: "Caveat_400Regular",
    fontSize: 11,
    letterSpacing: 2,
    textTransform: "uppercase",
    marginBottom: 3,
  },
  stopTitle: {
    fontFamily: "Caveat_700Bold",
    fontSize: 28,
    color: INK,
    lineHeight: 32,
  },
  sectionTape: {
    position: "absolute",
    top: 55,
    width: 60,
    height: 12,
    borderRadius: 2,
    zIndex: 2,
  },

  // Photos
  photosCenter: {
    alignItems: "center",
    marginVertical: 12,
    paddingHorizontal: 20,
  },
  photosRow: {
    flexDirection: "row",
    justifyContent: "center",
    flexWrap: "wrap",
    marginVertical: 8,
    paddingHorizontal: 12,
  },

  // Polaroid
  polaroid: {
    backgroundColor: "#fff",
    paddingTop: 8,
    paddingHorizontal: 8,
    paddingBottom: 18,
    margin: 8,
    shadowColor: "#000",
    shadowOpacity: 0.22,
    shadowRadius: 14,
    shadowOffset: { width: 3, height: 5 },
    elevation: 5,
    position: "relative",
  },
  tape: {
    position: "absolute",
    top: -7,
    alignSelf: "center",
    left: "30%",
    width: 52,
    height: 13,
    borderRadius: 2,
    zIndex: 10,
  },
  polaroidCaption: {
    fontFamily: "Caveat_400Regular",
    fontSize: 12,
    color: "#5C4033",
    textAlign: "center",
    marginTop: 5,
    lineHeight: 16,
  },

  extraBadge: {
    width: 80,
    height: 80,
    backgroundColor: "#fff",
    borderRadius: 4,
    alignItems: "center",
    justifyContent: "center",
    margin: 8,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 2, height: 3 },
    elevation: 3,
  },
  extraBadgeText: {
    fontFamily: "Caveat_700Bold",
    fontSize: 22,
    color: "#8B7355",
  },

  // Text
  journalText: {
    fontFamily: "Caveat_400Regular",
    color: INK,
    lineHeight: 28,
    marginHorizontal: 24,
    marginBottom: 6,
  },
  journalTextFirst: { fontSize: 21 },
  journalTextBody: { fontSize: 18, fontStyle: "italic" },

  // Audio
  audioPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 24,
    marginVertical: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderLeftWidth: 3,
    borderRadius: 4,
    backgroundColor: "rgba(232,72,85,0.05)",
  },
  audioPillIcon: { fontSize: 16 },
  audioPillText: {
    fontFamily: "Caveat_400Regular",
    fontSize: 17,
  },

  // Coords
  coords: {
    fontFamily: "Inter_400Regular",
    fontSize: 9,
    color: "rgba(0,0,0,0.2)",
    marginHorizontal: 24,
    marginTop: 4,
    letterSpacing: 0.4,
  },

  // Connector
  connector: {
    alignItems: "center",
    paddingVertical: 8,
    gap: 5,
  },
  connectorDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    opacity: 0.6,
  },
  connectorArrow: {
    fontFamily: "Caveat_700Bold",
    fontSize: 22,
    marginTop: 2,
  },

  // Footer
  footer: {
    backgroundColor: PAPER,
    paddingVertical: 52,
    paddingHorizontal: 36,
    alignItems: "center",
    borderTopWidth: 2,
    borderStyle: "dashed",
    borderColor: "rgba(0,0,0,0.08)",
    gap: 10,
  },
  footerStar: {
    fontFamily: "Caveat_700Bold",
    fontSize: 52,
    color: "#E84855",
    lineHeight: 56,
  },
  footerTitle: {
    fontFamily: "Caveat_700Bold",
    fontSize: 38,
    color: INK,
  },
  footerSub: {
    fontFamily: "Caveat_400Regular",
    fontSize: 20,
    color: "#8B7355",
    textAlign: "center",
    lineHeight: 30,
  },
  footerCredit: {
    fontFamily: "Inter_400Regular",
    fontSize: 10,
    color: "rgba(0,0,0,0.2)",
    marginTop: 24,
    letterSpacing: 0.5,
  },
});
