import { CameraView, useCameraPermissions } from "expo-camera";
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { Audio, Video, ResizeMode } from "expo-av";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  FlatList,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import MiniMap from "@/components/MiniMap";
import { SoundtrackPill } from "@/components/SoundtrackPill";
import { useSoundtrack } from "@/context/SoundtrackContext";
import { getMediaServingUrl } from "@/utils/uploadMedia";

const { width: SW, height: SH } = Dimensions.get("window");
const CORAL = "#E84855";

// ─── Types ───────────────────────────────────────────────────────────────────
type StoryBlock = {
  id: string;
  type: "text" | "image" | "audio" | "video";
  text?: string;
  url?: string;
};

type BlockGroup =
  | { kind: "text"; blocks: StoryBlock[] }
  | { kind: "imageCarousel"; blocks: StoryBlock[] }
  | { kind: "audio"; block: StoryBlock }
  | { kind: "video"; block: StoryBlock };

type CameraPhase = "navigating" | "unlocking" | "memories";

export interface Props {
  bearing: number;
  heading: number;
  distance: number | null;
  destinationTitle: string;
  locationRef?: string;
  isNearby: boolean;
  onArrived: () => void;
  isArrived: boolean;
  storyBlocks: StoryBlock[];
  onReadyForNext: () => void;
  isLastWaypoint: boolean;
  waypointIndex: number;
  totalWaypoints: number;
  currentPos: { lat: number; lng: number } | null;
  waypointTarget: { latitude: number; longitude: number };
  paddingTop: number;
  paddingBottom: number;
  creatorName: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
function formatDist(d: number | null): string {
  if (d === null) return "Locating…";
  if (d < 1000) return `${Math.round(d)} m`;
  return `${(d / 1000).toFixed(1)} km`;
}

function getDirectionLabel(a: number): string {
  if (a <= 22 || a >= 338) return "You're facing it  ✦";
  if (a < 68) return "Angle slightly right  →";
  if (a < 112) return "Turn right  →";
  if (a < 180) return "Look behind — right  ↷";
  if (a < 248) return "Look behind — left  ↶";
  if (a < 292) return "Turn left  ←";
  return "Angle slightly left  ←";
}

function groupBlocks(blocks: StoryBlock[]): BlockGroup[] {
  const result: BlockGroup[] = [];
  let i = 0;
  while (i < blocks.length) {
    const b = blocks[i];
    if (b.type === "image") {
      const imgs = [b];
      while (i + 1 < blocks.length && blocks[i + 1].type === "image") { i++; imgs.push(blocks[i]); }
      result.push({ kind: "imageCarousel", blocks: imgs });
    } else if (b.type === "text") {
      const txts = [b];
      while (i + 1 < blocks.length && blocks[i + 1].type === "text") { i++; txts.push(blocks[i]); }
      result.push({ kind: "text", blocks: txts });
    } else if (b.type === "audio") {
      result.push({ kind: "audio", block: b });
    } else {
      result.push({ kind: "video", block: b });
    }
    i++;
  }
  return result;
}

function fmt(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// ─── Text memory card ─────────────────────────────────────────────────────────
function TextMemoryCard({ blocks, creatorName }: { blocks: StoryBlock[]; creatorName: string }) {
  const floatAnim = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 550, useNativeDriver: true }).start();
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, { toValue: 1, duration: 3000, useNativeDriver: true }),
        Animated.timing(floatAnim, { toValue: 0, duration: 3000, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  const translateY = floatAnim.interpolate({ inputRange: [0, 1], outputRange: [0, -8] });

  return (
    <Animated.View style={[styles.textCard, { opacity: fadeAnim, transform: [{ translateY }] }]}>
      <Text style={styles.textQuote}>"</Text>
      <Text style={styles.textBody}>{blocks.map((b) => b.text ?? "").join("\n\n")}</Text>
      <Text style={styles.textCreator}>— {creatorName}</Text>
    </Animated.View>
  );
}

// ─── Photo gallery ────────────────────────────────────────────────────────────
function PhotoGallery({ blocks }: { blocks: StoryBlock[] }) {
  const [page, setPage] = useState(0);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }).start();
  }, []);

  const urls = blocks.filter((b) => b.url).map((b) => getMediaServingUrl(b.url!));

  return (
    <Animated.View style={[styles.photoCard, { opacity: fadeAnim }]}>
      <FlatList
        data={urls}
        keyExtractor={(u) => u}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        bounces={false}
        initialNumToRender={1}
        maxToRenderPerBatch={2}
        onMomentumScrollEnd={(e) => {
          setPage(Math.round(e.nativeEvent.contentOffset.x / (SW - 48)));
        }}
        renderItem={({ item: url }) => (
          <Image source={{ uri: url }} style={styles.photoItem} resizeMode="cover" />
        )}
      />
      {urls.length > 1 && (
        <View style={styles.photoDots}>
          {urls.map((_, i) => (
            <View key={i} style={[styles.photoDot, i === page && styles.photoDotActive]} />
          ))}
        </View>
      )}
    </Animated.View>
  );
}

// ─── Audio memory card ────────────────────────────────────────────────────────
// Uses mountedRef pattern to prevent race conditions during async Sound loading.
// Sound is loaded eagerly on mount so seeking and scrubbing work immediately.
function AudioMemoryCard({ url }: { url: string }) {
  const { duck, unduck } = useSoundtrack();
  const mountedRef = useRef(true);
  const soundRef = useRef<Audio.Sound | null>(null);
  const barWidthRef = useRef(0);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [positionMs, setPositionMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);

  useEffect(() => {
    mountedRef.current = true;
    let createdSound: Audio.Sound | null = null;

    Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }).start();

    (async () => {
      try {
        await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
        const { sound } = await Audio.Sound.createAsync(
          { uri: url },
          { shouldPlay: false, progressUpdateIntervalMillis: 150 },
          (status) => {
            if (!mountedRef.current) return;
            if (!status.isLoaded) {
              if (status.error) setHasError(true);
              return;
            }
            setPositionMs(status.positionMillis ?? 0);
            if (status.durationMillis) setDurationMs(status.durationMillis);
            setIsPlaying(status.isPlaying ?? false);
            if (status.didJustFinish) {
              setIsPlaying(false);
              setPositionMs(0);
            }
          }
        );
        // Check if still mounted after the async gap
        if (!mountedRef.current) {
          await sound.unloadAsync().catch(() => {});
          return;
        }
        createdSound = sound;
        soundRef.current = sound;
        setIsLoading(false);
      } catch {
        if (mountedRef.current) { setIsLoading(false); setHasError(true); }
      }
    })();

    return () => {
      mountedRef.current = false;
      soundRef.current = null;
      // createdSound is safe to unload even if still in flight — we checked mountedRef above
      createdSound?.unloadAsync().catch(() => {});
    };
  }, [url]);

  // Duck background soundtrack while voice memo plays
  useEffect(() => {
    if (isPlaying) duck();
    else unduck();
    return () => { unduck(); };
  }, [isPlaying]);

  async function togglePlay() {
    const s = soundRef.current;
    if (!s || isLoading || hasError) return;
    try {
      if (isPlaying) {
        await s.pauseAsync();
      } else {
        if (durationMs > 0 && positionMs >= durationMs - 200) {
          await s.setPositionAsync(0);
        }
        await s.playAsync();
      }
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
  }

  async function skip(deltaMs: number) {
    const s = soundRef.current;
    if (!s || isLoading) return;
    try {
      const target = Math.max(0, Math.min(positionMs + deltaMs, durationMs > 0 ? durationMs : 0));
      await s.setPositionAsync(target);
    } catch {}
  }

  function handleTrackPress(locationX: number) {
    const s = soundRef.current;
    if (!s || isLoading || durationMs === 0 || barWidthRef.current === 0) return;
    const ratio = Math.max(0, Math.min(1, locationX / barWidthRef.current));
    s.setPositionAsync(Math.round(ratio * durationMs)).catch(() => {});
  }

  const pct = durationMs > 0 ? Math.min(positionMs / durationMs, 1) : 0;

  return (
    <Animated.View style={[styles.audioCard, { opacity: fadeAnim }]}>
      {/* Header */}
      <View style={styles.audioHeader}>
        <Feather name="mic" size={14} color={CORAL} />
        <Text style={styles.audioTitle}>Voice Memory</Text>
        {isLoading && <ActivityIndicator size="small" color={CORAL} style={{ marginLeft: 8 }} />}
      </View>

      {hasError ? (
        <Text style={styles.audioError}>Could not load audio</Text>
      ) : (
        <>
          {/* Tap-to-seek scrubber */}
          <TouchableOpacity
            activeOpacity={1}
            onLayout={(e) => { barWidthRef.current = e.nativeEvent.layout.width; }}
            onPress={(e) => handleTrackPress(e.nativeEvent.locationX)}
            style={styles.scrubberTouch}
          >
            <View style={styles.scrubberBg}>
              <View style={[styles.scrubberFill, { width: `${pct * 100}%` as `${number}%` }]} />
            </View>
            <View
              style={[
                styles.scrubberThumb,
                { left: `${Math.max(0, Math.min(96, pct * 100))}%` as `${number}%` },
              ]}
            />
          </TouchableOpacity>

          {/* Time row */}
          <View style={styles.audioTimeRow}>
            <Text style={styles.audioTime}>{fmt(positionMs)}</Text>
            <Text style={styles.audioTime}>{durationMs > 0 ? fmt(durationMs) : "--:--"}</Text>
          </View>

          {/* Controls: skip-15 | play/pause | skip+15 */}
          <View style={styles.audioControls}>
            <TouchableOpacity
              hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
              onPress={() => skip(-15000)}
            >
              <View style={styles.skipWrap}>
                <Feather name="rotate-ccw" size={16} color="rgba(255,255,255,0.55)" />
                <Text style={styles.skipNum}>15</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.audioPlayBtn, (isLoading || hasError) && { opacity: 0.4 }]}
              onPress={togglePlay}
              disabled={isLoading || hasError}
              activeOpacity={0.8}
            >
              <Feather name={isPlaying ? "pause" : "play"} size={26} color="#fff" />
            </TouchableOpacity>

            <TouchableOpacity
              hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
              onPress={() => skip(15000)}
            >
              <View style={styles.skipWrap}>
                <Text style={styles.skipNum}>15</Text>
                <Feather name="rotate-cw" size={16} color="rgba(255,255,255,0.55)" />
              </View>
            </TouchableOpacity>
          </View>
        </>
      )}
    </Animated.View>
  );
}

// ─── Video memory card ────────────────────────────────────────────────────────
function VideoMemoryCard({ url }: { url: string }) {
  const { duck, unduck } = useSoundtrack();
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const [isReady, setIsReady] = useState(false);
  const [isVidPlaying, setIsVidPlaying] = useState(false);

  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }).start();
  }, []);

  // Duck background soundtrack while video plays
  useEffect(() => {
    if (isVidPlaying) duck();
    else unduck();
    return () => { unduck(); };
  }, [isVidPlaying]);

  return (
    <Animated.View style={[styles.videoCard, { opacity: fadeAnim }]}>
      {!isReady && (
        <View style={styles.videoLoader}>
          <ActivityIndicator color={CORAL} size="large" />
          <Text style={styles.videoLoaderText}>Loading video…</Text>
        </View>
      )}
      <Video
        source={{ uri: url }}
        style={[styles.videoPlayer, !isReady && StyleSheet.absoluteFill]}
        resizeMode={ResizeMode.CONTAIN}
        useNativeControls
        shouldPlay={false}
        isLooping={false}
        progressUpdateIntervalMillis={250}
        onReadyForDisplay={() => setIsReady(true)}
        onLoad={() => setIsReady(true)}
        onPlaybackStatusUpdate={(s) => {
          if (s.isLoaded) setIsVidPlaying(s.isPlaying ?? false);
        }}
      />
    </Animated.View>
  );
}

// ─── Unlock animation ─────────────────────────────────────────────────────────
function UnlockOverlay() {
  const ring1 = useRef(new Animated.Value(0)).current;
  const ring2 = useRef(new Animated.Value(0)).current;
  const ring3 = useRef(new Animated.Value(0)).current;
  const textAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const makeRing = (anim: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, { toValue: 1, duration: 1800, useNativeDriver: true }),
          Animated.timing(anim, { toValue: 0, duration: 0, useNativeDriver: true }),
        ])
      );
    makeRing(ring1, 0).start();
    makeRing(ring2, 450).start();
    makeRing(ring3, 900).start();
    Animated.timing(textAnim, { toValue: 1, duration: 700, delay: 350, useNativeDriver: true }).start();
  }, []);

  const makeRingStyle = (anim: Animated.Value) => ({
    opacity: anim.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0.75, 0.35, 0] }),
    transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.35, 2.5] }) }],
  });

  return (
    <View style={styles.unlockOverlay}>
      <Animated.View style={[styles.unlockRing, makeRingStyle(ring1)]} />
      <Animated.View style={[styles.unlockRing, makeRingStyle(ring2)]} />
      <Animated.View style={[styles.unlockRing, makeRingStyle(ring3)]} />
      <Animated.View style={[styles.unlockTextWrap, { opacity: textAnim }]}>
        <Text style={styles.unlockStar}>✦</Text>
        <Text style={styles.unlockTitle}>Memory Unlocked</Text>
        <Text style={styles.unlockSub}>Look around you</Text>
      </Animated.View>
    </View>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
export function CameraImmersionView({
  bearing,
  heading,
  distance,
  destinationTitle,
  locationRef,
  isNearby,
  onArrived,
  isArrived,
  storyBlocks,
  onReadyForNext,
  isLastWaypoint,
  waypointIndex,
  totalWaypoints,
  currentPos,
  waypointTarget,
  paddingTop,
  paddingBottom,
  creatorName,
}: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const [phase, setPhase] = useState<CameraPhase>("navigating");
  const [groupIdx, setGroupIdx] = useState(0);

  // Arrow animations
  const arrowRotAnim = useRef(new Animated.Value(0)).current;
  const currentRotRef = useRef(0);
  const glowAnim = useRef(new Animated.Value(0)).current;
  const ringAnim = useRef(new Animated.Value(0)).current;
  const btnPulseAnim = useRef(new Animated.Value(1)).current;

  const relativeAngle = (bearing - heading + 360) % 360;
  const isFacing = relativeAngle <= 22 || relativeAngle >= 338;

  // Transition: isArrived flip → unlocking → memories
  useEffect(() => {
    if (isArrived && phase === "navigating") {
      setPhase("unlocking");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const t = setTimeout(() => {
        setPhase("memories");
        setGroupIdx(0);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      }, 2200);
      return () => clearTimeout(t);
    }
  }, [isArrived]);

  // Reset phase when waypointIndex changes (moving to next stop)
  useEffect(() => {
    setPhase("navigating");
    setGroupIdx(0);
  }, [waypointIndex]);

  // Arrow spring
  useEffect(() => {
    if (phase !== "navigating") return;
    let delta = relativeAngle - currentRotRef.current;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    const target = currentRotRef.current + delta;
    currentRotRef.current = target;
    Animated.spring(arrowRotAnim, { toValue: target, useNativeDriver: true, damping: 15, stiffness: 80 }).start();
  }, [relativeAngle, phase]);

  // Glow pulse
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, { toValue: 1, duration: 1400, useNativeDriver: true }),
        Animated.timing(glowAnim, { toValue: 0.2, duration: 1400, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  // Expanding ring
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(ringAnim, { toValue: 1, duration: 2200, useNativeDriver: true }),
        Animated.delay(500),
        Animated.timing(ringAnim, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  // Button pulse when nearby
  useEffect(() => {
    if (!isNearby) { btnPulseAnim.setValue(1); return; }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(btnPulseAnim, { toValue: 1.04, duration: 700, useNativeDriver: true }),
        Animated.timing(btnPulseAnim, { toValue: 1, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [isNearby]);

  const groups = groupBlocks(storyBlocks);
  const currentGroup = groups[groupIdx];
  const isLastGroup = groupIdx === groups.length - 1;

  const handleNextGroup = useCallback(() => {
    if (isLastGroup) {
      onReadyForNext();
      setPhase("navigating");
      setGroupIdx(0);
    } else {
      setGroupIdx((i) => i + 1);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  }, [isLastGroup, onReadyForNext]);

  const handlePrevGroup = useCallback(() => {
    if (groupIdx > 0) {
      setGroupIdx((i) => i - 1);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  }, [groupIdx]);

  if (!permission) return null;

  if (!permission.granted) {
    return (
      <View style={styles.permissionBox}>
        <LinearGradient colors={["rgba(10,2,5,0.96)", "rgba(30,8,16,0.98)"]} style={StyleSheet.absoluteFill} />
        <View style={[styles.permissionContent, { paddingTop: paddingTop + 60 }]}>
          <View style={styles.permissionIconRing}>
            <Feather name="camera" size={36} color={CORAL} />
          </View>
          <Text style={styles.permissionTitle}>Camera Immersion</Text>
          <Text style={styles.permissionBody}>
            See your memories layered into the world. Allow camera access for the full experience.
          </Text>
          <TouchableOpacity style={styles.permissionBtn} onPress={requestPermission} activeOpacity={0.85}>
            <Feather name="camera" size={15} color="#fff" />
            <Text style={styles.permissionBtnText}>Enable Camera</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const arrowRotate = arrowRotAnim.interpolate({ inputRange: [-720, 720], outputRange: ["-720deg", "720deg"] });
  const ringScale = ringAnim.interpolate({ inputRange: [0, 1], outputRange: [0.6, 2.2] });
  const ringOpacity = ringAnim.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0.65, 0.3, 0] });

  return (
    <View style={StyleSheet.absoluteFill}>
      {/* Live camera — always on */}
      <CameraView style={StyleSheet.absoluteFill} facing="back" />

      {/* Vignettes */}
      <LinearGradient
        colors={["rgba(0,0,0,0.80)", "rgba(0,0,0,0.22)", "transparent"]}
        style={styles.vignetteTop}
        pointerEvents="none"
      />
      <LinearGradient
        colors={["transparent", "rgba(0,0,0,0.55)", "rgba(0,0,0,0.92)"]}
        style={styles.vignetteBottom}
        pointerEvents="none"
      />

      {/* ══════════════════════════════════════════
          NAVIGATING
      ══════════════════════════════════════════ */}
      {phase === "navigating" && (
        <>
          {/* Destination label */}
          <View style={[styles.topCard, { paddingTop: paddingTop + 70 }]} pointerEvents="none">
            <Text style={styles.topEyebrow}>HEADING TO</Text>
            {locationRef ? (
              <>
                <Text style={styles.topTitle} numberOfLines={2}>{locationRef}</Text>
                <Text style={styles.topSubtitle} numberOfLines={1}>{destinationTitle}</Text>
              </>
            ) : (
              <Text style={styles.topTitle} numberOfLines={2}>{destinationTitle}</Text>
            )}
            {distance !== null && (
              <View style={styles.distPill}>
                <Feather name="navigation" size={11} color={CORAL} />
                <Text style={styles.distPillText}>{formatDist(distance)}</Text>
              </View>
            )}
          </View>

          {/* Compass arrow */}
          <View style={styles.arrowCenter} pointerEvents="none">
            <Animated.View style={[styles.pulsingRing, { opacity: ringOpacity, transform: [{ scale: ringScale }] }]} />
            <Animated.View style={[styles.arrowGlow, { opacity: glowAnim }]} />
            <Animated.View style={[styles.arrowWrap, { transform: [{ rotate: arrowRotate }] }]}>
              <View style={styles.arrowHead} />
              <View style={styles.arrowStem} />
            </Animated.View>
            <View style={[styles.dirPill, isFacing && styles.dirPillActive]}>
              <Text style={[styles.dirLabel, isFacing && styles.dirLabelActive]}>
                {getDirectionLabel(relativeAngle)}
              </Text>
            </View>
          </View>

          {/* Bottom: mini map + arrived button */}
          <View style={[styles.navBottom, { paddingBottom: paddingBottom + 8 }]}>
            <View style={styles.navMapWrap}>
              <MiniMap currentPos={currentPos} target={waypointTarget} style={styles.navMap} />
              <View style={styles.navMapOverlay} pointerEvents="none" />
            </View>
            <Animated.View style={[styles.arrivedWrap, { transform: [{ scale: btnPulseAnim }] }]}>
              <TouchableOpacity
                style={[
                  styles.arrivedBtn,
                  {
                    backgroundColor: isNearby ? CORAL : "rgba(255,255,255,0.09)",
                    borderColor: isNearby ? "rgba(232,72,85,0.5)" : "rgba(255,255,255,0.15)",
                    shadowOpacity: isNearby ? 0.5 : 0,
                  },
                ]}
                onPress={onArrived}
                disabled={!isNearby}
                activeOpacity={0.85}
              >
                <Feather name="map-pin" size={18} color={isNearby ? "#fff" : "rgba(255,255,255,0.3)"} />
                <Text style={[styles.arrivedText, { color: isNearby ? "#fff" : "rgba(255,255,255,0.3)" }]}>
                  {isNearby ? "I'm Here!" : "Keep walking…"}
                </Text>
              </TouchableOpacity>
            </Animated.View>
          </View>

          <Text style={[styles.navCredit, { bottom: paddingBottom + 74 }]} pointerEvents="none">
            A memory by {creatorName}
          </Text>
        </>
      )}

      {/* ══════════════════════════════════════════
          UNLOCKING
      ══════════════════════════════════════════ */}
      {phase === "unlocking" && <UnlockOverlay />}

      {/* ══════════════════════════════════════════
          MEMORIES
      ══════════════════════════════════════════ */}
      {phase === "memories" && currentGroup && (
        <View style={[StyleSheet.absoluteFill, styles.memContainer]}>
          {/* Stop title */}
          <View style={[styles.memTopInfo, { paddingTop: paddingTop + 66 }]} pointerEvents="none">
            <Text style={styles.memEyebrow}>✦  MEMORY {waypointIndex + 1} OF {totalWaypoints}</Text>
            <Text style={styles.memTitle} numberOfLines={2}>{destinationTitle}</Text>
            {locationRef ? (
              <Text style={styles.memLocationRef} numberOfLines={1}>{locationRef}</Text>
            ) : null}
          </View>

          {/* Memory card — fills flex space, anchored to bottom of flex column */}
          <View style={styles.memCardArea}>
            {currentGroup.kind === "text" && (
              <TextMemoryCard
                key={`t-${waypointIndex}-${groupIdx}`}
                blocks={currentGroup.blocks}
                creatorName={creatorName}
              />
            )}
            {currentGroup.kind === "imageCarousel" && (
              <PhotoGallery
                key={`p-${waypointIndex}-${groupIdx}`}
                blocks={currentGroup.blocks}
              />
            )}
            {currentGroup.kind === "audio" && currentGroup.block.url && (
              <AudioMemoryCard
                key={`a-${waypointIndex}`}
                url={getMediaServingUrl(currentGroup.block.url)}
              />
            )}
            {currentGroup.kind === "video" && currentGroup.block.url && (
              <VideoMemoryCard
                key={`v-${waypointIndex}`}
                url={getMediaServingUrl(currentGroup.block.url)}
              />
            )}
          </View>

          {/* Bottom: mini map + back/next navigation */}
          <View style={[styles.memBottom, { paddingBottom: paddingBottom + 10 }]}>
            <View style={styles.memBottomRow}>
              {/* Mini map */}
              <View style={styles.memMapWrap}>
                <MiniMap currentPos={currentPos} target={waypointTarget} style={styles.memMap} />
                <View style={styles.memMapOverlay} pointerEvents="none" />
              </View>

              {/* Progress dots + back + next */}
              <View style={styles.memNav}>
                {groups.length > 1 && (
                  <View style={styles.groupDots}>
                    {groups.map((_, i) => (
                      <View
                        key={i}
                        style={[
                          styles.groupDot,
                          i < groupIdx && styles.groupDotDone,
                          i === groupIdx && styles.groupDotActive,
                        ]}
                      />
                    ))}
                  </View>
                )}

                <View style={styles.memNavBtns}>
                  {groupIdx > 0 && (
                    <TouchableOpacity
                      style={styles.backBtn}
                      onPress={handlePrevGroup}
                      activeOpacity={0.8}
                    >
                      <Feather name="chevron-left" size={16} color="rgba(255,255,255,0.8)" />
                      <Text style={styles.backBtnText}>Back</Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[
                      styles.nextBtn,
                      isLastGroup && isLastWaypoint && styles.nextBtnFinal,
                      groupIdx === 0 && styles.nextBtnFull,
                    ]}
                    onPress={handleNextGroup}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.nextBtnText}>
                      {isLastGroup
                        ? isLastWaypoint
                          ? "Complete Journey"
                          : "Done Here"
                        : "Next"}
                    </Text>
                    {isLastGroup && isLastWaypoint ? (
                      <Feather name="heart" size={14} color="#fff" style={{ marginLeft: 4 }} />
                    ) : (
                      <Feather name="chevron-right" size={14} color="#fff" style={{ marginLeft: 2 }} />
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  // Permission
  permissionBox: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "flex-start" },
  permissionContent: { alignItems: "center", paddingHorizontal: 36, gap: 18, zIndex: 1, flex: 1, justifyContent: "center" },
  permissionIconRing: { width: 84, height: 84, borderRadius: 42, backgroundColor: "rgba(232,72,85,0.12)", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(232,72,85,0.28)" },
  permissionTitle: { fontSize: 24, fontFamily: "Inter_700Bold", color: "#fff", textAlign: "center", letterSpacing: -0.3 },
  permissionBody: { fontSize: 15, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.55)", textAlign: "center", lineHeight: 24 },
  permissionBtn: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: CORAL, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28, marginTop: 4 },
  permissionBtnText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: "#fff" },

  // Vignettes
  vignetteTop: { position: "absolute", top: 0, left: 0, right: 0, height: 260, zIndex: 1 },
  vignetteBottom: { position: "absolute", bottom: 0, left: 0, right: 0, height: 340, zIndex: 1 },

  // ── NAVIGATING ──
  topCard: { position: "absolute", top: 0, left: 0, right: 0, alignItems: "center", paddingHorizontal: 28, gap: 6, zIndex: 2 },
  topEyebrow: { fontSize: 10, fontFamily: "Inter_600SemiBold", color: "rgba(255,255,255,0.50)", letterSpacing: 2.5 },
  topTitle: { fontSize: 26, fontFamily: "Inter_700Bold", color: "#fff", textAlign: "center", textShadowColor: "rgba(0,0,0,0.55)", textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 10, letterSpacing: -0.2 },
  topSubtitle: { fontSize: 13, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.60)", textAlign: "center", letterSpacing: 0.2, marginTop: 2 },
  distPill: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: "rgba(255,255,255,0.12)", borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5, borderWidth: 0.5, borderColor: "rgba(255,255,255,0.2)", marginTop: 2 },
  distPillText: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: "#fff" },

  arrowCenter: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", zIndex: 2, marginBottom: 60 },
  pulsingRing: { position: "absolute", width: 148, height: 148, borderRadius: 74, borderWidth: 1.5, borderColor: "rgba(232,72,85,0.75)" },
  arrowGlow: { position: "absolute", width: 72, height: 72, borderRadius: 36, backgroundColor: "rgba(232,72,85,0.28)" },
  arrowWrap: { alignItems: "center", marginBottom: 6 },
  arrowHead: { width: 0, height: 0, borderLeftWidth: 20, borderRightWidth: 20, borderBottomWidth: 42, borderLeftColor: "transparent", borderRightColor: "transparent", borderBottomColor: CORAL, shadowColor: CORAL, shadowOpacity: 0.7, shadowRadius: 16, shadowOffset: { width: 0, height: 0 }, elevation: 8 },
  arrowStem: { width: 11, height: 26, backgroundColor: CORAL, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, shadowColor: CORAL, shadowOpacity: 0.5, shadowRadius: 10, elevation: 4 },
  dirPill: { marginTop: 22, backgroundColor: "rgba(0,0,0,0.42)", borderRadius: 22, paddingHorizontal: 18, paddingVertical: 8, borderWidth: 0.5, borderColor: "rgba(255,255,255,0.14)" },
  dirPillActive: { backgroundColor: "rgba(232,72,85,0.22)", borderColor: "rgba(232,72,85,0.45)" },
  dirLabel: { fontSize: 13, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.72)", letterSpacing: 0.2 },
  dirLabelActive: { color: "#fff", fontFamily: "Inter_600SemiBold" },

  navBottom: { position: "absolute", bottom: 0, left: 0, right: 0, paddingHorizontal: 16, zIndex: 4, flexDirection: "row", alignItems: "flex-end", gap: 12 },
  navMapWrap: { width: 110, height: 82, borderRadius: 14, overflow: "hidden", borderWidth: 1.5, borderColor: "rgba(255,255,255,0.22)", flexShrink: 0 },
  navMap: { flex: 1 },
  navMapOverlay: { ...StyleSheet.absoluteFillObject, borderRadius: 12 },
  arrivedWrap: { flex: 1 },
  arrivedBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", borderRadius: 18, paddingVertical: 17, gap: 8, borderWidth: 0.5, shadowColor: CORAL, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  arrivedText: { fontSize: 17, fontFamily: "Inter_600SemiBold" },
  navCredit: { position: "absolute", alignSelf: "center", left: 0, right: 0, textAlign: "center", fontSize: 12, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.30)", zIndex: 4 },

  // ── UNLOCKING ──
  unlockOverlay: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", zIndex: 5, backgroundColor: "rgba(0,0,0,0.32)" },
  unlockRing: { position: "absolute", width: 160, height: 160, borderRadius: 80, borderWidth: 2, borderColor: CORAL },
  unlockTextWrap: { alignItems: "center", gap: 10 },
  unlockStar: { fontSize: 44, color: CORAL, textShadowColor: CORAL, textShadowRadius: 20, textShadowOffset: { width: 0, height: 0 } },
  unlockTitle: { fontSize: 28, fontFamily: "Inter_700Bold", color: "#fff", letterSpacing: -0.3, textShadowColor: "rgba(0,0,0,0.6)", textShadowRadius: 12, textShadowOffset: { width: 0, height: 2 } },
  unlockSub: { fontSize: 15, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.58)", letterSpacing: 0.3 },

  // ── MEMORIES ──
  memContainer: { flexDirection: "column", zIndex: 3 },
  memTopInfo: { alignItems: "center", paddingHorizontal: 28, gap: 5 },
  memEyebrow: { fontSize: 10, fontFamily: "Inter_600SemiBold", color: CORAL, letterSpacing: 2.5 },
  memTitle: { fontSize: 24, fontFamily: "Inter_700Bold", color: "#fff", textAlign: "center", letterSpacing: -0.2, textShadowColor: "rgba(0,0,0,0.55)", textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 8 },
  memLocationRef: { fontSize: 12, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.55)", textAlign: "center", letterSpacing: 0.3, marginTop: 3 },

  memCardArea: { flex: 1, justifyContent: "flex-end", paddingHorizontal: 16, paddingBottom: 12 },

  // Text card
  textCard: { backgroundColor: "rgba(8,3,6,0.80)", borderRadius: 24, paddingHorizontal: 24, paddingTop: 18, paddingBottom: 22, borderWidth: 0.5, borderColor: "rgba(255,255,255,0.14)", maxHeight: SH * 0.40, overflow: "hidden" },
  textQuote: { fontSize: 52, color: CORAL, opacity: 0.55, fontFamily: "Inter_700Bold", lineHeight: 52, marginBottom: -16, marginLeft: -3 },
  textBody: { fontSize: 19, fontFamily: "Caveat_400Regular", color: "rgba(255,255,255,0.94)", lineHeight: 30, letterSpacing: 0.2 },
  textCreator: { fontSize: 13, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.38)", marginTop: 14 },

  // Photo gallery
  photoCard: { borderRadius: 20, overflow: "hidden", backgroundColor: "rgba(0,0,0,0.5)", borderWidth: 0.5, borderColor: "rgba(255,255,255,0.15)" },
  photoItem: { width: SW - 48, height: Math.round((SW - 48) * 0.72), backgroundColor: "#111" },
  photoDots: { flexDirection: "row", justifyContent: "center", gap: 6, paddingVertical: 10, backgroundColor: "rgba(0,0,0,0.55)" },
  photoDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.28)" },
  photoDotActive: { backgroundColor: CORAL, width: 18, borderRadius: 4 },

  // Audio card
  audioCard: { backgroundColor: "rgba(8,3,6,0.84)", borderRadius: 22, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 20, borderWidth: 0.5, borderColor: "rgba(255,255,255,0.14)" },
  audioHeader: { flexDirection: "row", alignItems: "center", gap: 7, marginBottom: 14 },
  audioTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "rgba(255,255,255,0.80)", flex: 1 },
  audioError: { fontSize: 13, fontFamily: "Inter_400Regular", color: "rgba(255,80,80,0.8)", marginTop: 8 },
  // Scrubber
  scrubberTouch: { paddingVertical: 10, marginBottom: 2 },
  scrubberBg: { height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.16)", overflow: "hidden" },
  scrubberFill: { height: 4, borderRadius: 2, backgroundColor: CORAL },
  scrubberThumb: { position: "absolute", top: 6, width: 14, height: 14, borderRadius: 7, backgroundColor: "#fff", marginLeft: -7, shadowColor: "#000", shadowOpacity: 0.4, shadowRadius: 4, elevation: 3 },
  audioTimeRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 12 },
  audioTime: { fontSize: 11, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.38)" },
  audioControls: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 28 },
  skipWrap: { flexDirection: "row", alignItems: "center", gap: 3 },
  skipNum: { fontSize: 11, fontFamily: "Inter_600SemiBold", color: "rgba(255,255,255,0.55)" },
  audioPlayBtn: { width: 54, height: 54, borderRadius: 27, backgroundColor: CORAL, alignItems: "center", justifyContent: "center", shadowColor: CORAL, shadowOpacity: 0.5, shadowRadius: 12, elevation: 5 },

  // Video card
  videoCard: { borderRadius: 20, overflow: "hidden", backgroundColor: "#000", borderWidth: 0.5, borderColor: "rgba(255,255,255,0.12)", height: Math.round((SW - 48) * 0.58) },
  videoPlayer: { flex: 1 },
  videoLoader: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", gap: 10, zIndex: 1 },
  videoLoaderText: { fontSize: 13, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.45)" },

  // Memories bottom
  memBottom: { paddingHorizontal: 16 },
  memBottomRow: { flexDirection: "row", alignItems: "flex-end", gap: 12 },
  memMapWrap: { width: 100, height: 76, borderRadius: 14, overflow: "hidden", borderWidth: 1.5, borderColor: "rgba(255,255,255,0.25)", flexShrink: 0 },
  memMap: { flex: 1 },
  memMapOverlay: { ...StyleSheet.absoluteFillObject, borderRadius: 12 },
  memNav: { flex: 1, gap: 8, alignItems: "flex-end" },
  groupDots: { flexDirection: "row", gap: 6, alignItems: "center" },
  groupDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: "rgba(255,255,255,0.22)" },
  groupDotActive: { backgroundColor: CORAL, width: 18, borderRadius: 4 },
  groupDotDone: { backgroundColor: "rgba(255,255,255,0.52)" },
  memNavBtns: { flexDirection: "row", gap: 8, alignItems: "center" },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(255,255,255,0.12)", borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, borderWidth: 0.5, borderColor: "rgba(255,255,255,0.18)" },
  backBtnText: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "rgba(255,255,255,0.80)" },
  nextBtn: { flexDirection: "row", alignItems: "center", backgroundColor: CORAL, borderRadius: 14, paddingHorizontal: 18, paddingVertical: 12, shadowColor: CORAL, shadowOpacity: 0.4, shadowRadius: 10, elevation: 5 },
  nextBtnFull: { paddingHorizontal: 24 },
  nextBtnFinal: { backgroundColor: "#2D6E4E" },
  nextBtnText: { fontSize: 14, fontFamily: "Inter_700Bold", color: "#fff", letterSpacing: -0.1 },
});
