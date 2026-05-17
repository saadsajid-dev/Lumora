/**
 * RecapModal.tsx — Cinematic Experience Recap v2
 *
 * Scene structure: Intro → Route Map → Stop Montage × N → Outro
 * Visual language: layered polaroid cards, collages, voice/text/video memory cards.
 *                  NOT a fullscreen slideshow.
 * Soundtrack: own trimmed Audio.Sound session, fully separate from the
 *             journey's SoundtrackContext. Respects creator-selected start/end.
 * Controls: auto-paced with always-visible manual prev / next navigation.
 */
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { Audio } from "expo-av";
import * as Sharing from "expo-sharing";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Image,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { captureRef } from "react-native-view-shot";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Tour, Waypoint } from "@workspace/api-client-react";
import { getMediaServingUrl } from "@/utils/uploadMedia";

// ─── Constants ───────────────────────────────────────────────────────────────

const { width: SW, height: SH } = Dimensions.get("window");
const CORAL   = "#E84855";
const CARD_W  = SW * 0.47;
const CARD_H  = CARD_W * 1.22;
// Route map canvas dimensions (sits in the vertical center of the route scene)
const MAP_W   = SW - 48;
const MAP_H   = Math.round(SH * 0.44);
const MAP_PAD = 34;

// ─── Types ────────────────────────────────────────────────────────────────────

type BlockType = "text" | "image" | "audio" | "video";

type LocalBlock = {
  id: string;
  type: BlockType;
  text?: string;
  url?: string;
};

type RecapStop = {
  title: string;
  locationRef?: string;
  latitude?: number | null;
  longitude?: number | null;
  index: number;
  blocks: LocalBlock[];
};

type RecapScene =
  | { kind: "intro" }
  | { kind: "route"; stops: RecapStop[] }
  | { kind: "montage"; stop: RecapStop; total: number }
  | { kind: "outro" };

// ─── Data utilities ───────────────────────────────────────────────────────────

function getBlocks(wp: Waypoint): LocalBlock[] {
  const stored = wp.storyBlocks as LocalBlock[] | null | undefined;
  if (stored && stored.length > 0) {
    return stored.map((b) => ({
      id: b.id,
      type: b.type as BlockType,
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
    const t: BlockType = att.type === "photo" ? "image" : (att.type as BlockType);
    result.push({ id: att.url, type: t, url: att.url });
  }
  return result;
}

function buildScenes(tour: Tour): RecapScene[] {
  const wps = [...(tour.waypoints ?? [])].sort((a, b) => a.orderIndex - b.orderIndex);
  const stops: RecapStop[] = wps.map((wp, i) => ({
    title: wp.title,
    locationRef: wp.locationRef ?? undefined,
    latitude:  wp.latitude,
    longitude: wp.longitude,
    index: i,
    blocks: getBlocks(wp),
  }));
  return [
    { kind: "intro" },
    { kind: "route", stops },
    ...stops.map((stop): RecapScene => ({ kind: "montage", stop, total: stops.length })),
    { kind: "outro" },
  ];
}

function getSceneDuration(scene: RecapScene): number {
  if (scene.kind === "intro") return 3000;
  if (scene.kind === "route") return Math.min(6400, 1500 + scene.stops.length * 700);
  if (scene.kind === "outro") return 0; // user-controlled
  const blockCount = scene.stop.blocks.length;
  return Math.min(7800, 3400 + blockCount * 700);
}

// ─── Route map geometry ───────────────────────────────────────────────────────

type Point = { x: number; y: number };

function buildMapPoints(stops: RecapStop[]): Point[] {
  const withCoords = stops.filter((s) => s.latitude != null && s.longitude != null);
  if (withCoords.length >= 2) {
    const lats = withCoords.map((s) => s.latitude!);
    const lngs = withCoords.map((s) => s.longitude!);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
    const latRange = maxLat - minLat || 0.001;
    const lngRange = maxLng - minLng || 0.001;
    return stops.map((s) => {
      const lat = s.latitude  ?? (minLat + maxLat) / 2;
      const lng = s.longitude ?? (minLng + maxLng) / 2;
      return {
        x: MAP_PAD + ((lng - minLng) / lngRange) * (MAP_W - MAP_PAD * 2),
        y: MAP_PAD + ((maxLat - lat) / latRange) * (MAP_H - MAP_PAD * 2),
      };
    });
  }
  // Fallback: gentle sine-wave path when no GPS data
  const n = stops.length;
  if (n === 0) return [];
  if (n === 1) return [{ x: MAP_W / 2, y: MAP_H / 2 }];
  return stops.map((_, i) => ({
    x: MAP_PAD + (i / (n - 1)) * (MAP_W - MAP_PAD * 2),
    y: MAP_H / 2 + Math.sin((i / (n - 1)) * Math.PI) * MAP_H * 0.22,
  }));
}

// ─── IntroScene ───────────────────────────────────────────────────────────────

function IntroScene({ tour }: { tour: Tour }) {
  const glowAnim   = useRef(new Animated.Value(0.7)).current;
  const titleFade  = useRef(new Animated.Value(0)).current;
  const titleSlide = useRef(new Animated.Value(20)).current;
  const pillFade   = useRef(new Animated.Value(0)).current;
  const wpCount    = (tour.waypoints ?? []).length;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(titleFade,  { toValue: 1, duration: 700, delay: 300, useNativeDriver: true }),
      Animated.timing(titleSlide, { toValue: 0, duration: 700, delay: 300, useNativeDriver: true }),
      Animated.timing(pillFade,   { toValue: 1, duration: 600, delay: 900, useNativeDriver: true }),
    ]).start();
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(glowAnim, { toValue: 1,   duration: 1300, useNativeDriver: true }),
      Animated.timing(glowAnim, { toValue: 0.55, duration: 1300, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, []);

  return (
    <View style={StyleSheet.absoluteFill}>
      <LinearGradient colors={["#06020E", "#180A14", "#080410"]} style={StyleSheet.absoluteFill} />
      <View style={styles.introCenterContent}>
        <Animated.Text style={[styles.introSparkle, { opacity: glowAnim }]}>✦</Animated.Text>
        <Text style={styles.introEyebrow}>MEMORY RECAP</Text>
        <Animated.Text
          style={[styles.introTitle, { opacity: titleFade, transform: [{ translateY: titleSlide }] }]}
          numberOfLines={3}
        >
          {tour.title}
        </Animated.Text>
        <Animated.Text style={[styles.introBy, { opacity: titleFade }]}>
          by {tour.creatorName}
        </Animated.Text>
        <Animated.View style={[styles.introPill, { opacity: pillFade }]}>
          <Feather name="map-pin" size={11} color={CORAL} />
          <Text style={styles.introPillText}>
            {wpCount} {wpCount === 1 ? "stop" : "stops"} · a real journey
          </Text>
        </Animated.View>
      </View>
      {/* subtle light streak */}
      <View style={styles.introStreak} pointerEvents="none" />
    </View>
  );
}

// ─── RouteScene ───────────────────────────────────────────────────────────────

function RouteScene({ stops }: { stops: RecapStop[] }) {
  const points     = buildMapPoints(stops);
  const dotAnims   = useRef(stops.map(() => new Animated.Value(0))).current;
  const lineAnims  = useRef(stops.length > 1 ? stops.slice(0, -1).map(() => new Animated.Value(0)) : []).current;
  const labelAnims = useRef(stops.map(() => new Animated.Value(0))).current;
  const camPan     = useRef(new Animated.Value(0)).current;
  const fadeinAll  = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeinAll, { toValue: 1, duration: 700, useNativeDriver: true }).start();
    Animated.timing(camPan,    { toValue: 1, duration: 9000, useNativeDriver: true }).start();

    const sequence: Animated.CompositeAnimation[] = [Animated.delay(400)];
    for (let i = 0; i < stops.length; i++) {
      sequence.push(
        Animated.parallel([
          Animated.spring(dotAnims[i],  { toValue: 1, tension: 140, friction: 7,  useNativeDriver: true }),
          Animated.timing(labelAnims[i], { toValue: 1, duration: 380, useNativeDriver: true }),
        ])
      );
      if (i < stops.length - 1) {
        sequence.push(Animated.delay(120));
        sequence.push(Animated.timing(lineAnims[i], { toValue: 1, duration: 440, useNativeDriver: true }));
      }
      sequence.push(Animated.delay(80));
    }
    Animated.sequence(sequence).start();
  }, []);

  const mapTransX = camPan.interpolate({ inputRange: [0, 1], outputRange: [6, -6] });
  const mapTransY = camPan.interpolate({ inputRange: [0, 1], outputRange: [4, -4] });
  const mapScale  = camPan.interpolate({ inputRange: [0, 1], outputRange: [1.0, 1.04] });

  const gpsCount = stops.filter((s) => s.latitude != null && s.longitude != null).length;

  return (
    <View style={StyleSheet.absoluteFill}>
      <LinearGradient colors={["#04020C", "#0C0617", "#060310"]} style={StyleSheet.absoluteFill} />

      {/* Subtle grid */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {[1, 2, 3, 4].map((i) => (
          <View key={i} style={[styles.gridH, { top: SH * 0.15 * i }]} />
        ))}
        {[1, 2, 3, 4].map((i) => (
          <View key={i} style={[styles.gridV, { left: SW * 0.20 * i }]} />
        ))}
      </View>

      {/* Route scene label */}
      <View style={styles.routeHeader}>
        <Text style={styles.routeEyebrow}>JOURNEY ROUTE</Text>
        <Text style={styles.routeSubtitle}>
          {stops.length} {stops.length === 1 ? "stop" : "stops"}
          {gpsCount > 0 ? " · GPS mapped" : ""}
        </Text>
      </View>

      {/* Map canvas */}
      <Animated.View
        style={[
          styles.mapCanvas,
          {
            opacity: fadeinAll,
            transform: [{ translateX: mapTransX }, { translateY: mapTransY }, { scale: mapScale }],
          },
        ]}
      >
        {/* Connecting lines */}
        {points.slice(0, -1).map((pt, i) => {
          const next  = points[i + 1];
          const dx    = next.x - pt.x;
          const dy    = next.y - pt.y;
          const len   = Math.sqrt(dx * dx + dy * dy);
          const angle = Math.atan2(dy, dx) * (180 / Math.PI);
          const cx    = (pt.x + next.x) / 2;
          const cy    = (pt.y + next.y) / 2;
          return (
            <Animated.View
              key={`line-${i}`}
              style={{
                position: "absolute",
                left:   cx - len / 2,
                top:    cy - 1,
                width:  len,
                height: 1.5,
                backgroundColor: "rgba(232,72,85,0.55)",
                borderRadius: 1,
                opacity: lineAnims[i],
                transform: [{ rotate: `${angle}deg` }],
              }}
            />
          );
        })}

        {/* Stop dots */}
        {points.map((pt, i) => (
          <Animated.View
            key={`dot-${i}`}
            style={[
              styles.mapDot,
              i === 0 && styles.mapDotFirst,
              i === stops.length - 1 && styles.mapDotLast,
              {
                left:    pt.x - 8,
                top:     pt.y - 8,
                opacity: dotAnims[i],
                transform: [{ scale: dotAnims[i] }],
              },
            ]}
          >
            <Text style={styles.mapDotNum}>{i + 1}</Text>
          </Animated.View>
        ))}

        {/* Stop labels */}
        {stops.map((stop, i) => {
          const pt = points[i];
          const isRight = pt && pt.x > MAP_W * 0.55;
          return (
            <Animated.View
              key={`lbl-${i}`}
              style={[
                styles.mapLabel,
                isRight && styles.mapLabelRight,
                {
                  left:    isRight ? undefined : (pt?.x ?? 0) + 16,
                  right:   isRight ? MAP_W - (pt?.x ?? 0) + 16 : undefined,
                  top:     (pt?.y ?? 0) - 11,
                  opacity: labelAnims[i],
                },
              ]}
            >
              <Text style={styles.mapLabelText} numberOfLines={1}>
                {stop.locationRef ?? stop.title}
              </Text>
            </Animated.View>
          );
        })}
      </Animated.View>

      {/* Compass fragment — immersion reference */}
      <View style={styles.compassFragment} pointerEvents="none">
        <Text style={styles.compassN}>N</Text>
        <View style={styles.compassCircle} />
        <Text style={styles.compassLabel}>navigated</Text>
      </View>
    </View>
  );
}

// ─── Memory card sub-components ───────────────────────────────────────────────

function PolaroidCard({
  url,
  rotation,
  offsetX,
  offsetY,
  delay,
}: {
  url: string;
  rotation: number;
  offsetX: number;
  offsetY: number;
  delay: number;
}) {
  const scale   = useRef(new Animated.Value(0.84)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 1, delay, tension: 105, friction: 9, useNativeDriver: true,
      }),
      Animated.timing(opacity, { toValue: 1, duration: 380, delay, useNativeDriver: true }),
    ]).start();
  }, []);

  return (
    <Animated.View
      style={[
        styles.polaroidCard,
        {
          position: "absolute",
          left:      offsetX,
          top:       offsetY,
          opacity,
          transform: [{ scale }, { rotate: `${rotation}deg` }],
        },
      ]}
    >
      <Image
        source={{ uri: url }}
        style={styles.polaroidImage}
        resizeMode="cover"
      />
      <View style={styles.polaroidFoot} />
    </Animated.View>
  );
}

function TextMemoryCard({ text, delay }: { text: string; delay: number }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const transY  = useRef(new Animated.Value(14)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 500, delay, useNativeDriver: true }),
      Animated.timing(transY,  { toValue: 0, duration: 500, delay, useNativeDriver: true }),
    ]).start();
  }, []);

  return (
    <Animated.View
      style={[styles.textCard, { opacity, transform: [{ translateY: transY }] }]}
    >
      <Text style={styles.textCardMark}>❝</Text>
      <Text style={styles.textCardText} numberOfLines={6}>{text}</Text>
    </Animated.View>
  );
}

function AudioMemoryCard({ delay }: { delay: number }) {
  const count    = 14;
  const barAnims = useRef(
    Array.from({ length: count }, () => new Animated.Value(0.25 + Math.random() * 0.5))
  ).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(opacity, { toValue: 1, duration: 480, delay, useNativeDriver: true }).start();
    barAnims.forEach((anim, i) => {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(anim, {
            toValue:  0.15 + Math.random() * 0.85,
            duration: 280 + i * 45,
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue:  0.08 + Math.random() * 0.45,
            duration: 260 + i * 35,
            useNativeDriver: true,
          }),
        ])
      );
      setTimeout(() => loop.start(), i * 40);
    });
  }, []);

  return (
    <Animated.View style={[styles.audioCard, { opacity }]}>
      <View style={styles.audioCardTop}>
        <Feather name="mic" size={13} color={CORAL} />
        <Text style={styles.audioCardLabel}>Voice Memory</Text>
      </View>
      <View style={styles.waveformRow}>
        {barAnims.map((anim, i) => (
          <Animated.View
            key={i}
            style={[styles.waveBar, { transform: [{ scaleY: anim }] }]}
          />
        ))}
      </View>
    </Animated.View>
  );
}

function VideoMemoryCard({ url, delay }: { url?: string; delay: number }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const scale   = useRef(new Animated.Value(0.94)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 480, delay, useNativeDriver: true }),
      Animated.spring(scale, {
        toValue: 1, delay, tension: 90, friction: 9, useNativeDriver: true,
      }),
    ]).start();
  }, []);

  return (
    <Animated.View style={[styles.videoCard, { opacity, transform: [{ scale }] }]}>
      {url ? (
        <Image
          source={{ uri: getMediaServingUrl(url) }}
          style={styles.videoThumb}
          resizeMode="cover"
        />
      ) : (
        <LinearGradient colors={["#1A0B18", "#0D0510"]} style={styles.videoThumb} />
      )}
      <LinearGradient
        colors={["transparent", "rgba(0,0,0,0.72)"]}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.videoPlayBtn}>
        <Feather name="play" size={19} color="#fff" />
      </View>
      <Text style={styles.videoLabel}>Video</Text>
    </Animated.View>
  );
}

// ─── StopMontageScene ─────────────────────────────────────────────────────────

function StopMontageScene({ stop, total }: { stop: RecapStop; total: number }) {
  const images = stop.blocks.filter((b) => b.type === "image" && b.url);
  const texts  = stop.blocks.filter((b) => b.type === "text"  && b.text);
  const audios = stop.blocks.filter((b) => b.type === "audio");
  const videos = stop.blocks.filter((b) => b.type === "video");

  const hdrFade  = useRef(new Animated.Value(0)).current;
  const hdrSlide = useRef(new Animated.Value(-16)).current;
  const immFade  = useRef(new Animated.Value(0)).current;
  const floatY   = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(hdrFade,  { toValue: 1, duration: 600, delay: 150, useNativeDriver: true }),
      Animated.timing(hdrSlide, { toValue: 0, duration: 600, delay: 150, useNativeDriver: true }),
      Animated.timing(immFade,  { toValue: 1, duration: 800, delay: 1200, useNativeDriver: true }),
    ]).start();
    // Subtle floating on header
    const float = Animated.loop(
      Animated.sequence([
        Animated.timing(floatY, { toValue: -4, duration: 2200, useNativeDriver: true }),
        Animated.timing(floatY, { toValue:  0, duration: 2200, useNativeDriver: true }),
      ])
    );
    float.start();
    return () => float.stop();
  }, []);

  const bgImageUrl = images[0]?.url ? getMediaServingUrl(images[0].url) : null;

  // Layout strategy based on content
  const hasMulti  = images.length >= 2;
  const hasSingle = images.length === 1;
  const textDelay = images.length * 150 + 340;
  const audioDelay = images.length * 150 + videos.length * 180 + 300;

  // Polaroid placements for 1, 2, or 3 images
  const placements: Array<{ offsetX: number; offsetY: number; rotation: number }> = [
    { offsetX: 16,            offsetY: 18, rotation: -3.8 },
    { offsetX: SW * 0.42,     offsetY: 58, rotation:  2.6 },
    { offsetX: 34,            offsetY: CARD_H * 0.64, rotation: -2.2 },
  ];
  const singlePlacement = {
    offsetX: (SW - CARD_W) / 2 - 10,
    offsetY: 10,
    rotation: -1.6,
  };

  return (
    <View style={StyleSheet.absoluteFill}>
      {/* Blurred photo backdrop */}
      {bgImageUrl ? (
        <>
          <Image
            source={{ uri: bgImageUrl }}
            style={StyleSheet.absoluteFillObject}
            resizeMode="cover"
            blurRadius={Platform.OS === "ios" ? 24 : 14}
          />
          <LinearGradient
            colors={[
              "rgba(4,2,12,0.88)",
              "rgba(4,2,12,0.52)",
              "rgba(4,2,12,0.86)",
            ]}
            style={StyleSheet.absoluteFill}
          />
        </>
      ) : (
        <LinearGradient
          colors={["#05030E", "#0E0619", "#080412"]}
          style={StyleSheet.absoluteFill}
        />
      )}

      {/* Stop header */}
      <Animated.View
        style={[
          styles.montageHeader,
          { opacity: hdrFade, transform: [{ translateX: hdrSlide }, { translateY: floatY }] },
        ]}
      >
        <View style={styles.montageStopChip}>
          <Text style={styles.montageStopNum}>STOP {stop.index + 1} / {total}</Text>
        </View>
        {stop.locationRef ? (
          <View style={styles.montageLocRow}>
            <Feather name="map-pin" size={9} color={CORAL} />
            <Text style={styles.montageLoc} numberOfLines={1}>{stop.locationRef}</Text>
          </View>
        ) : null}
        <Text style={styles.montageTitle} numberOfLines={2}>{stop.title}</Text>
      </Animated.View>

      {/* Memory cards canvas */}
      <View style={styles.montageCanvas}>

        {/* Multi-image polaroid collage */}
        {hasMulti &&
          images.slice(0, 3).map((block, i) => (
            <PolaroidCard
              key={block.id}
              url={getMediaServingUrl(block.url!)}
              rotation={placements[i]?.rotation ?? 0}
              offsetX={placements[i]?.offsetX ?? 0}
              offsetY={placements[i]?.offsetY ?? 0}
              delay={i * 160}
            />
          ))
        }

        {/* Single image — centred editorial */}
        {hasSingle && (
          <PolaroidCard
            url={getMediaServingUrl(images[0].url!)}
            rotation={singlePlacement.rotation}
            offsetX={singlePlacement.offsetX}
            offsetY={singlePlacement.offsetY}
            delay={0}
          />
        )}

        {/* Video card — shown when no images */}
        {videos.length > 0 && images.length === 0 && (
          <VideoMemoryCard url={videos[0].url} delay={180} />
        )}

        {/* Audio card */}
        {audios.length > 0 && (
          <AudioMemoryCard delay={audioDelay} />
        )}

        {/* Text memory card — shown when no images/video, or as supplement */}
        {texts.length > 0 && images.length < 2 && videos.length === 0 && (
          <TextMemoryCard text={texts[0].text!} delay={textDelay} />
        )}

        {/* Blank stop fallback */}
        {images.length === 0 && videos.length === 0 && audios.length === 0 && texts.length === 0 && (
          <View style={styles.emptyStop}>
            <Feather name="map-pin" size={26} color={CORAL} />
            <Text style={styles.emptyStopTitle}>{stop.title}</Text>
          </View>
        )}
      </View>

      {/* Navigation / immersion reference fragment */}
      <Animated.View style={[styles.immersionRef, { opacity: immFade }]} pointerEvents="none">
        <View style={styles.immersionDot} />
        <Text style={styles.immersionText}>memory discovered</Text>
        <View style={styles.immersionLine} />
      </Animated.View>
    </View>
  );
}

// ─── OutroScene ───────────────────────────────────────────────────────────────

function OutroScene({ tour }: { tour: Tour }) {
  const glow    = useRef(new Animated.Value(0.65)).current;
  const fade    = useRef(new Animated.Value(0)).current;
  const slide   = useRef(new Animated.Value(26)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade,  { toValue: 1, duration: 900, useNativeDriver: true }),
      Animated.timing(slide, { toValue: 0, duration: 900, useNativeDriver: true }),
    ]).start();
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, { toValue: 1,   duration: 1600, useNativeDriver: true }),
        Animated.timing(glow, { toValue: 0.50, duration: 1600, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  const wpCount = (tour.waypoints ?? []).length;

  return (
    <View style={StyleSheet.absoluteFill}>
      <LinearGradient colors={["#080210", "#1C0A10", "#2A0F18"]} style={StyleSheet.absoluteFill} />
      <Animated.View
        style={[styles.outroCenterContent, { opacity: fade, transform: [{ translateY: slide }] }]}
      >
        <Animated.Text style={[styles.outroSparkle, { opacity: glow }]}>✦</Animated.Text>
        <Text style={styles.outroCaptured}>Journey captured.</Text>
        <Text style={styles.outroTitle} numberOfLines={2}>{tour.title}</Text>
        <Text style={styles.outroCreator}>by {tour.creatorName}</Text>
        <View style={styles.outroMeta}>
          <Feather name="map-pin" size={11} color={CORAL} />
          <Text style={styles.outroMetaText}>
            {wpCount} {wpCount === 1 ? "stop" : "stops"} · real world
          </Text>
        </View>
        <View style={styles.outroLogoRow}>
          <Text style={styles.outroLumora}>MADE WITH LUMORA</Text>
        </View>
      </Animated.View>
    </View>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export interface RecapModalProps {
  visible: boolean;
  onClose: () => void;
  tour: Tour;
}

export function RecapModal({ visible, onClose, tour }: RecapModalProps) {
  const insets = useSafeAreaInsets();

  const [sceneIndex,    setSceneIndex]    = useState(0);
  const [shareLoading,  setShareLoading]  = useState(false);
  const [shareSuccess,  setShareSuccess]  = useState(false);

  const containerRef  = useRef<View>(null);
  const soundRef      = useRef<Audio.Sound | null>(null);
  const timerRef      = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exitTimerRef  = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fadeAnim      = useRef(new Animated.Value(0)).current;

  const scenes       = buildScenes(tour);
  const currentScene = scenes[sceneIndex];
  const isOutro      = currentScene?.kind === "outro";
  const canGoPrev    = sceneIndex > 0;
  const canGoNext    = !isOutro;

  // ── Own soundtrack session ─────────────────────────────────────────────────

  useEffect(() => {
    if (!visible) return;
    const raw = tour.soundtrackUrl;
    if (!raw) return;

    const url = raw.startsWith("http://") || raw.startsWith("https://")
      ? raw : getMediaServingUrl(raw);

    const startMs = tour.soundtrackStartMs ?? 0;
    const endMs   = tour.soundtrackEndMs   ?? 0;
    const hasClip = startMs > 0 || endMs > 0;

    let mounted = true;
    (async () => {
      try {
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: false,
          playsInSilentModeIOS: true,
          staysActiveInBackground: false,
        });
        const { sound } = await Audio.Sound.createAsync(
          { uri: url },
          { shouldPlay: true, volume: 0, isLooping: !hasClip, positionMillis: startMs },
        );
        if (!mounted) { await sound.unloadAsync().catch(() => {}); return; }

        // Clip looping: seek back to startMs when endMs is hit
        if (hasClip) {
          sound.setOnPlaybackStatusUpdate((status) => {
            if (!status.isLoaded) return;
            if (endMs && status.positionMillis >= endMs - 120) {
              sound.setPositionAsync(startMs).catch(() => {});
            }
          });
        }

        soundRef.current = sound;

        // Gradual volume fade-in over ~1.5 s
        let vol = 0;
        const tick = setInterval(async () => {
          if (!mounted) { clearInterval(tick); return; }
          vol = Math.min(0.62, vol + 0.04);
          await sound.setVolumeAsync(vol).catch(() => {});
          if (vol >= 0.62) clearInterval(tick);
        }, 75);
      } catch {}
    })();

    return () => {
      mounted = false;
      soundRef.current?.stopAsync().catch(() => {});
      soundRef.current?.unloadAsync().catch(() => {});
      soundRef.current = null;
    };
  }, [visible]);

  // ── Scene sequencer ────────────────────────────────────────────────────────

  const goToScene = useCallback(
    (next: number) => {
      clearTimeout(timerRef.current!);
      clearTimeout(exitTimerRef.current!);
      Animated.timing(fadeAnim, { toValue: 0, duration: 300, useNativeDriver: true }).start(() => {
        setSceneIndex(next);
      });
    },
    [],
  );

  useEffect(() => {
    if (!visible) return;
    const scene = scenes[sceneIndex];
    const dur   = getSceneDuration(scene);

    fadeAnim.setValue(0);
    Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }).start();

    if (dur === 0) return; // outro — user-controlled

    exitTimerRef.current = setTimeout(() => {
      Animated.timing(fadeAnim, { toValue: 0, duration: 360, useNativeDriver: true }).start();
    }, dur - 420);

    timerRef.current = setTimeout(() => {
      setSceneIndex((i) => Math.min(i + 1, scenes.length - 1));
    }, dur);

    return () => {
      clearTimeout(timerRef.current!);
      clearTimeout(exitTimerRef.current!);
    };
  }, [sceneIndex, visible]);

  // ── Reset on open ──────────────────────────────────────────────────────────

  useEffect(() => {
    if (visible) {
      setSceneIndex(0);
      setShareSuccess(false);
    } else {
      clearTimeout(timerRef.current!);
      clearTimeout(exitTimerRef.current!);
    }
  }, [visible]);

  // ── Handlers ───────────────────────────────────────────────────────────────

  const handlePrev = useCallback(() => {
    if (!canGoPrev) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    goToScene(sceneIndex - 1);
  }, [canGoPrev, sceneIndex, goToScene]);

  const handleNext = useCallback(() => {
    if (!canGoNext) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    goToScene(sceneIndex + 1);
  }, [canGoNext, sceneIndex, goToScene]);

  const handleReplay = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setShareSuccess(false);
    goToScene(0);
  }, [goToScene]);

  const handleShare = useCallback(async () => {
    if (shareLoading) return;
    setShareLoading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const uri = await captureRef(containerRef, {
        format: "jpg",
        quality: 0.95,
        result: "tmpfile",
      });
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, {
          mimeType: "image/jpeg",
          dialogTitle: `Share recap — ${tour.title}`,
        });
      }
      setShareSuccess(true);
    } catch {}
    setShareLoading(false);
  }, [shareLoading, tour.title]);

  const handleClose = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onClose();
  }, [onClose]);

  const pt = Platform.OS === "web" ? 56 : insets.top + 14;
  const pb = Platform.OS === "web" ? 36 : insets.bottom + 16;

  const sceneLabel =
    currentScene?.kind === "intro"   ? "intro"  :
    currentScene?.kind === "route"   ? "route"  :
    currentScene?.kind === "montage" ? `stop ${currentScene.stop.index + 1}` :
    "outro";

  return (
    <Modal
      visible={visible}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <View ref={containerRef} style={styles.container} collapsable={false}>

        {/* Scene layer — fades between scenes */}
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: fadeAnim }]}>
          {currentScene?.kind === "intro" && (
            <IntroScene key={sceneIndex} tour={tour} />
          )}
          {currentScene?.kind === "route" && (
            <RouteScene key={sceneIndex} stops={currentScene.stops} />
          )}
          {currentScene?.kind === "montage" && (
            <StopMontageScene
              key={sceneIndex}
              stop={currentScene.stop}
              total={currentScene.total}
            />
          )}
          {currentScene?.kind === "outro" && (
            <OutroScene key={sceneIndex} tour={tour} />
          )}
        </Animated.View>

        {/* ── Top bar: progress dots + close ── */}
        <View style={[styles.topBar, { paddingTop: pt }]} pointerEvents="box-none">
          <View style={styles.sceneDots} pointerEvents="none">
            {scenes.map((_, i) => (
              <View
                key={i}
                style={[
                  styles.dot,
                  i < sceneIndex  && styles.dotDone,
                  i === sceneIndex && styles.dotActive,
                ]}
              />
            ))}
          </View>
          <TouchableOpacity
            style={styles.closeBtn}
            onPress={handleClose}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            activeOpacity={0.7}
          >
            <Feather name="x" size={20} color="rgba(255,255,255,0.80)" />
          </TouchableOpacity>
        </View>

        {/* ── Bottom: nav controls or outro actions ── */}
        <View style={[styles.bottomBar, { paddingBottom: pb }]}>
          {isOutro ? (
            <View style={styles.outroActions}>
              <TouchableOpacity
                style={[styles.shareBtn, shareSuccess && styles.shareBtnSuccess]}
                onPress={handleShare}
                disabled={shareLoading}
                activeOpacity={0.85}
              >
                {shareLoading ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <>
                    <Feather
                      name={shareSuccess ? "check" : "share-2"}
                      size={17}
                      color="#fff"
                    />
                    <Text style={styles.shareBtnText}>
                      {shareSuccess ? "Shared!" : "Share Recap"}
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.replayBtn}
                onPress={handleReplay}
                activeOpacity={0.8}
              >
                <Feather name="rotate-ccw" size={15} color="rgba(255,255,255,0.62)" />
                <Text style={styles.replayBtnText}>Watch again</Text>
              </TouchableOpacity>

              <Text style={styles.screenRecordHint}>
                Screen record to save as video
              </Text>
            </View>
          ) : (
            <View style={styles.navRow}>
              {/* Prev */}
              <TouchableOpacity
                style={styles.navChevron}
                onPress={handlePrev}
                disabled={!canGoPrev}
                hitSlop={{ top: 12, bottom: 12, left: 16, right: 16 }}
                activeOpacity={0.7}
              >
                <Feather
                  name="chevron-left"
                  size={24}
                  color={canGoPrev ? "rgba(255,255,255,0.72)" : "rgba(255,255,255,0.18)"}
                />
              </TouchableOpacity>

              {/* Scene label */}
              <View style={styles.navLabelWrap}>
                <Text style={styles.navLabel}>{sceneLabel}</Text>
              </View>

              {/* Next */}
              <TouchableOpacity
                style={styles.navChevron}
                onPress={handleNext}
                hitSlop={{ top: 12, bottom: 12, left: 16, right: 16 }}
                activeOpacity={0.7}
              >
                <Feather name="chevron-right" size={24} color="rgba(255,255,255,0.72)" />
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#04020C",
  },

  // ── Intro ──────────────────────────────────────────────────────────────────
  introCenterContent: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 40,
    gap: 8,
  },
  introSparkle: {
    fontSize: 48,
    color: CORAL,
    marginBottom: 2,
  },
  introEyebrow: {
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.40)",
    letterSpacing: 3.5,
    marginBottom: 4,
  },
  introTitle: {
    fontSize: 30,
    fontFamily: "Inter_700Bold",
    color: "#fff",
    textAlign: "center",
    letterSpacing: -0.4,
    lineHeight: 36,
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 14,
  },
  introBy: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.55)",
    letterSpacing: 0.2,
  },
  introPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(232,72,85,0.13)",
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderWidth: 0.5,
    borderColor: "rgba(232,72,85,0.38)",
    marginTop: 10,
  },
  introPillText: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: "#fff",
  },
  introStreak: {
    position: "absolute",
    top: SH * 0.25,
    left: -30,
    width: SW + 60,
    height: 1,
    backgroundColor: "rgba(232,72,85,0.08)",
    transform: [{ rotate: "-12deg" }],
  },

  // ── Route scene ────────────────────────────────────────────────────────────
  gridH: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: "rgba(255,255,255,0.025)",
  },
  gridV: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: "rgba(255,255,255,0.025)",
  },
  routeHeader: {
    position: "absolute",
    top: 110,
    left: 24,
    right: 24,
  },
  routeEyebrow: {
    fontSize: 9,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.36)",
    letterSpacing: 3.2,
    marginBottom: 4,
  },
  routeSubtitle: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
    color: "rgba(255,255,255,0.85)",
    letterSpacing: -0.3,
  },
  mapCanvas: {
    position: "absolute",
    left: 24,
    top: SH * 0.25,
    width: MAP_W,
    height: MAP_H,
  },
  mapDot: {
    position: "absolute",
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "rgba(232,72,85,0.30)",
    borderWidth: 1.5,
    borderColor: CORAL,
    alignItems: "center",
    justifyContent: "center",
  },
  mapDotFirst: {
    backgroundColor: CORAL,
  },
  mapDotLast: {
    backgroundColor: "rgba(232,72,85,0.65)",
  },
  mapDotNum: {
    fontSize: 7,
    fontFamily: "Inter_700Bold",
    color: "#fff",
  },
  mapLabel: {
    position: "absolute",
    maxWidth: 100,
  },
  mapLabelRight: {},
  mapLabelText: {
    fontSize: 10,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.60)",
    letterSpacing: 0.3,
  },
  compassFragment: {
    position: "absolute",
    bottom: 110,
    right: 24,
    alignItems: "center",
    gap: 3,
    opacity: 0.22,
  },
  compassN: {
    fontSize: 9,
    fontFamily: "Inter_700Bold",
    color: CORAL,
    letterSpacing: 1,
  },
  compassCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: "rgba(232,72,85,0.7)",
  },
  compassLabel: {
    fontSize: 7,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.5)",
    letterSpacing: 1.5,
  },

  // ── Stop montage ───────────────────────────────────────────────────────────
  montageHeader: {
    position: "absolute",
    top: 100,
    left: 24,
    right: 80,
    gap: 5,
  },
  montageStopChip: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(232,72,85,0.14)",
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderWidth: 0.5,
    borderColor: "rgba(232,72,85,0.35)",
    marginBottom: 2,
  },
  montageStopNum: {
    fontSize: 9,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.65)",
    letterSpacing: 2.0,
  },
  montageLocRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  montageLoc: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.52)",
    letterSpacing: 1.8,
  },
  montageTitle: {
    fontSize: 26,
    fontFamily: "Inter_700Bold",
    color: "#fff",
    letterSpacing: -0.3,
    lineHeight: 32,
    textShadowColor: "rgba(0,0,0,0.55)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 12,
  },
  montageCanvas: {
    position: "absolute",
    top: SH * 0.30,
    left: 0,
    right: 0,
    bottom: 90,
  },

  // ── Polaroid card ──────────────────────────────────────────────────────────
  polaroidCard: {
    width:          CARD_W,
    height:         CARD_H,
    backgroundColor: "#16101C",
    borderRadius:   4,
    padding:        5,
    shadowColor:    "#000",
    shadowOpacity:  0.65,
    shadowRadius:   18,
    shadowOffset:   { width: 0, height: 8 },
    elevation:      10,
    borderWidth:    0.5,
    borderColor:    "rgba(255,255,255,0.08)",
  },
  polaroidImage: {
    flex:         1,
    borderRadius: 2,
  },
  polaroidFoot: {
    height:          16,
    backgroundColor: "transparent",
  },

  // ── Text memory card ───────────────────────────────────────────────────────
  textCard: {
    position: "absolute",
    bottom: 30,
    left: 18,
    right: 18,
    backgroundColor: "rgba(12,6,20,0.82)",
    borderRadius: 16,
    padding: 20,
    borderWidth: 0.5,
    borderColor: "rgba(255,255,255,0.10)",
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
    gap: 6,
  },
  textCardMark: {
    fontSize: 22,
    color: CORAL,
    opacity: 0.7,
    lineHeight: 24,
  },
  textCardText: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.80)",
    fontStyle: "italic",
    lineHeight: 22,
  },

  // ── Audio memory card ──────────────────────────────────────────────────────
  audioCard: {
    position: "absolute",
    bottom: 40,
    left: 24,
    right: 24,
    backgroundColor: "rgba(12,6,20,0.85)",
    borderRadius: 16,
    padding: 18,
    borderWidth: 0.5,
    borderColor: "rgba(232,72,85,0.18)",
    gap: 12,
  },
  audioCardTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  audioCardLabel: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.55)",
    letterSpacing: 1.5,
  },
  waveformRow: {
    flexDirection: "row",
    alignItems: "center",
    height: 24,
    gap: 3,
  },
  waveBar: {
    width: 3,
    height: 22,
    borderRadius: 2,
    backgroundColor: CORAL,
    opacity: 0.75,
  },

  // ── Video memory card ──────────────────────────────────────────────────────
  videoCard: {
    position: "absolute",
    bottom: 40,
    left: 24,
    right: 24,
    height: (SW - 48) * 9 / 16,
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: "#0D0510",
    shadowColor: "#000",
    shadowOpacity: 0.60,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  videoThumb: {
    ...StyleSheet.absoluteFillObject,
  },
  videoPlayBtn: {
    position: "absolute",
    top: "50%",
    left: "50%",
    marginTop: -22,
    marginLeft: -22,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(0,0,0,0.55)",
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.5)",
    alignItems: "center",
    justifyContent: "center",
  },
  videoLabel: {
    position: "absolute",
    bottom: 10,
    left: 14,
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.60)",
    letterSpacing: 1.5,
  },

  // ── Empty stop ─────────────────────────────────────────────────────────────
  emptyStop: {
    position: "absolute",
    top: "30%",
    left: 0,
    right: 0,
    alignItems: "center",
    gap: 12,
  },
  emptyStopTitle: {
    fontSize: 20,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.50)",
    textAlign: "center",
    paddingHorizontal: 40,
  },

  // ── Immersion reference ────────────────────────────────────────────────────
  immersionRef: {
    position: "absolute",
    bottom: 98,
    right: 18,
    alignItems: "flex-end",
    gap: 4,
  },
  immersionDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: CORAL,
    opacity: 0.7,
  },
  immersionText: {
    fontSize: 8,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.30)",
    letterSpacing: 2.0,
  },
  immersionLine: {
    width: 32,
    height: 0.5,
    backgroundColor: "rgba(232,72,85,0.35)",
  },

  // ── Outro ──────────────────────────────────────────────────────────────────
  outroCenterContent: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 40,
    gap: 8,
  },
  outroSparkle: {
    fontSize: 54,
    color: CORAL,
    marginBottom: 4,
  },
  outroCaptured: {
    fontSize: 17,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.65)",
    letterSpacing: 0.3,
  },
  outroTitle: {
    fontSize: 26,
    fontFamily: "Inter_700Bold",
    color: "rgba(255,255,255,0.88)",
    textAlign: "center",
    letterSpacing: -0.3,
    lineHeight: 32,
    marginTop: 6,
  },
  outroCreator: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.45)",
  },
  outroMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 6,
  },
  outroMetaText: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.38)",
  },
  outroLogoRow: {
    marginTop: 18,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderWidth: 0.5,
    borderColor: "rgba(255,255,255,0.10)",
    borderRadius: 8,
  },
  outroLumora: {
    fontSize: 9,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.28)",
    letterSpacing: 3.5,
  },

  // ── Top bar ────────────────────────────────────────────────────────────────
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 10,
    gap: 10,
  },
  sceneDots: {
    flex: 1,
    flexDirection: "row",
    gap: 4,
    alignItems: "center",
  },
  dot: {
    flex: 1,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.18)",
    maxWidth: 36,
  },
  dotDone: {
    backgroundColor: "rgba(255,255,255,0.50)",
  },
  dotActive: {
    backgroundColor: CORAL,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.10)",
    alignItems: "center",
    justifyContent: "center",
  },

  // ── Bottom bar ─────────────────────────────────────────────────────────────
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 10,
  },

  // Nav controls (non-outro scenes)
  navRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 6,
  },
  navChevron: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  navLabelWrap: {
    flex: 1,
    alignItems: "center",
  },
  navLabel: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.40)",
    letterSpacing: 1.8,
    textTransform: "uppercase",
  },

  // Outro actions
  outroActions: {
    gap: 10,
    alignItems: "center",
  },
  shareBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    width: "100%",
    borderRadius: 16,
    paddingVertical: 16,
    backgroundColor: CORAL,
    shadowColor: CORAL,
    shadowOpacity: 0.45,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 7,
  },
  shareBtnSuccess: {
    backgroundColor: "#2E7D52",
    shadowColor: "#2E7D52",
  },
  shareBtnText: {
    fontSize: 17,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },
  replayBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingVertical: 10,
  },
  replayBtnText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.55)",
  },
  screenRecordHint: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.25)",
    letterSpacing: 0.3,
    marginTop: 2,
  },
});
