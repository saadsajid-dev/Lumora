import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  FlatList,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Audio, Video, ResizeMode } from "expo-av";
import { useGetTour, usePublishTour } from "@workspace/api-client-react";
import type { Waypoint } from "@workspace/api-client-react";
import { CompassArrow } from "@/components/CompassArrow";
import { CameraImmersionView } from "@/components/CameraImmersionView";
import MiniMap from "@/components/MiniMap";
import { SoundtrackPill } from "@/components/SoundtrackPill";
import { InlineGuideButton } from "@/components/LumoraGuide";
import { useSoundtrack } from "@/context/SoundtrackContext";
import { useColors } from "@/hooks/useColors";
import { getMediaServingUrl } from "@/utils/uploadMedia";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

type NavState = "navigating" | "revealed";

type LocalBlock = {
  id: string;
  type: "text" | "image" | "audio" | "video";
  text?: string;
  url?: string;
};

type BlockGroup =
  | { kind: "text"; blocks: LocalBlock[] }
  | { kind: "imageCarousel"; blocks: LocalBlock[] }
  | { kind: "audio"; block: LocalBlock }
  | { kind: "video"; block: LocalBlock };

// ─── Haversine helpers ────────────────────────────────────────────────────────

function calculateBearing(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): number {
  const dLon = ((to.lng - from.lng) * Math.PI) / 180;
  const lat1 = (from.lat * Math.PI) / 180;
  const lat2 = (to.lat * Math.PI) / 180;
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function calculateDistance(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): number {
  const R = 6371000;
  const phi1 = (from.lat * Math.PI) / 180;
  const phi2 = (to.lat * Math.PI) / 180;
  const dphi = ((to.lat - from.lat) * Math.PI) / 180;
  const dlambda = ((to.lng - from.lng) * Math.PI) / 180;
  const a =
    Math.sin(dphi / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dlambda / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ─── Story block helpers ──────────────────────────────────────────────────────

function getEffectiveStoryBlocks(wp: Waypoint): LocalBlock[] {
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
  if (wp.message) result.push({ id: "text-0", type: "text", text: wp.message });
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
  if (result.length === 0) result.push({ id: "empty", type: "text", text: "" });
  return result;
}

function groupBlocks(blocks: LocalBlock[]): BlockGroup[] {
  const groups: BlockGroup[] = [];
  let i = 0;
  while (i < blocks.length) {
    const b = blocks[i];
    if (b.type === "image") {
      const imgs = [b];
      while (i + 1 < blocks.length && blocks[i + 1].type === "image") { i++; imgs.push(blocks[i]); }
      groups.push({ kind: "imageCarousel", blocks: imgs });
    } else if (b.type === "text") {
      const texts = [b];
      while (i + 1 < blocks.length && blocks[i + 1].type === "text") { i++; texts.push(blocks[i]); }
      groups.push({ kind: "text", blocks: texts });
    } else if (b.type === "audio") {
      groups.push({ kind: "audio", block: b });
    } else {
      groups.push({ kind: "video", block: b });
    }
    i++;
  }
  return groups;
}

// ─── Waveform bars (deterministic) ───────────────────────────────────────────

const WAVE_HEIGHTS = Array.from({ length: 32 }, (_, i) => {
  const t = i / 32;
  return 5 + Math.abs(Math.sin(t * Math.PI * 3.7 + 0.6) * 24 + Math.cos(t * Math.PI * 8.1) * 8);
});

// ─── Audio player ─────────────────────────────────────────────────────────────

function AudioPlayer({ url }: { url: string }) {
  const { duck, unduck } = useSoundtrack();
  const mountedRef = useRef(true);
  const soundRef = useRef<Audio.Sound | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [positionMs, setPositionMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const barWidth = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    let createdSound: Audio.Sound | null = null;
    (async () => {
      try {
        await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
        const { sound } = await Audio.Sound.createAsync(
          { uri: url },
          { shouldPlay: false, progressUpdateIntervalMillis: 200 },
          (status) => {
            if (!mountedRef.current) return;
            if (!status.isLoaded) { if (status.error) setErrorMsg("Playback error"); setIsPlaying(false); return; }
            setPositionMs(status.positionMillis ?? 0);
            if (status.durationMillis) setDurationMs(status.durationMillis);
            setIsPlaying(status.isPlaying ?? false);
            if (status.didJustFinish) setIsPlaying(false);
          }
        );
        if (!mountedRef.current) { await sound.unloadAsync().catch(() => {}); return; }
        createdSound = sound;
        soundRef.current = sound;
        setIsLoading(false);
      } catch {
        if (mountedRef.current) { setIsLoading(false); setErrorMsg("Could not load audio"); }
      }
    })();
    return () => {
      mountedRef.current = false;
      soundRef.current = null;
      createdSound?.unloadAsync().catch(() => {});
    };
  }, [url]);

  useEffect(() => {
    if (isPlaying) duck(); else unduck();
    return () => { unduck(); };
  }, [isPlaying]);

  function fmt(ms: number) {
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  async function togglePlay() {
    const s = soundRef.current;
    if (!s || isLoading) return;
    try {
      if (isPlaying) await s.pauseAsync();
      else {
        if (durationMs > 0 && positionMs >= durationMs - 200) await s.setPositionAsync(0);
        await s.playAsync();
      }
    } catch { setErrorMsg("Could not play audio"); }
  }

  async function skip(deltaMs: number) {
    const s = soundRef.current;
    if (!s || isLoading) return;
    const target = Math.max(0, Math.min(positionMs + deltaMs, durationMs > 0 ? durationMs : positionMs));
    await s.setPositionAsync(target).catch(() => {});
  }

  async function handleSeek(locationX: number) {
    const s = soundRef.current;
    if (!s || !durationMs || barWidth.current === 0) return;
    const ratio = Math.max(0, Math.min(1, locationX / barWidth.current));
    await s.setPositionAsync(ratio * durationMs).catch(() => {});
  }

  const progress = durationMs > 0 ? positionMs / durationMs : 0;

  return (
    <View style={styles.audioCard}>
      <View style={styles.waveformRow}>
        {WAVE_HEIGHTS.map((h, i) => (
          <View key={i} style={[styles.waveBar, { height: h, backgroundColor: i / WAVE_HEIGHTS.length < progress ? "#E84855" : "rgba(232,72,85,0.18)" }]} />
        ))}
      </View>
      <Text style={styles.audioLabel}>Voice memory</Text>
      <TouchableOpacity onPress={(e) => handleSeek(e.nativeEvent.locationX)} style={styles.scrubberTrack} onLayout={(e) => { barWidth.current = e.nativeEvent.layout.width; }} activeOpacity={1}>
        <View style={styles.scrubberBg} />
        <View style={[styles.scrubberFill, { width: `${progress * 100}%` as `${number}%` }]} />
        <View style={[styles.scrubberThumb, { left: `${Math.max(0, Math.min(96, progress * 100))}%` as `${number}%` }]} />
      </TouchableOpacity>
      <View style={styles.timeRow}>
        <Text style={styles.timeText}>{fmt(positionMs)}</Text>
        <Text style={styles.timeText}>{durationMs > 0 ? fmt(durationMs) : "–:––"}</Text>
      </View>
      <View style={styles.audioControls}>
        <TouchableOpacity onPress={() => skip(-15000)} hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}>
          <View style={styles.skipWrap}><Feather name="rotate-ccw" size={15} color="rgba(232,72,85,0.65)" /><Text style={styles.skipLabel}>15</Text></View>
        </TouchableOpacity>
        <TouchableOpacity style={styles.playPauseBtn} onPress={togglePlay} disabled={isLoading}>
          {isLoading ? <ActivityIndicator color="#fff" size="small" /> : <Feather name={isPlaying ? "pause" : "play"} size={20} color="#fff" />}
        </TouchableOpacity>
        <TouchableOpacity onPress={() => skip(15000)} hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}>
          <View style={styles.skipWrap}><Text style={styles.skipLabel}>15</Text><Feather name="rotate-cw" size={15} color="rgba(232,72,85,0.65)" /></View>
        </TouchableOpacity>
      </View>
      {errorMsg && <Text style={styles.audioError}>{errorMsg}</Text>}
    </View>
  );
}

// ─── Video player ─────────────────────────────────────────────────────────────

function VideoPlayer({ url }: { url: string }) {
  const { duck, unduck } = useSoundtrack();
  const [isVidPlaying, setIsVidPlaying] = useState(false);

  useEffect(() => {
    if (isVidPlaying) duck(); else unduck();
    return () => { unduck(); };
  }, [isVidPlaying]);

  return (
    <View style={styles.videoWrap}>
      <Video
        source={{ uri: url }}
        style={styles.videoInner}
        useNativeControls
        resizeMode={ResizeMode.CONTAIN}
        isLooping={false}
        shouldPlay={false}
        onPlaybackStatusUpdate={(s) => { if (s.isLoaded) setIsVidPlaying(s.isPlaying ?? false); }}
      />
    </View>
  );
}

// ─── Image carousel ───────────────────────────────────────────────────────────

function ImageCarousel({ blocks, urls }: { blocks: LocalBlock[]; urls: string[] }) {
  const [activeIdx, setActiveIdx] = useState(0);

  if (blocks.length === 1) {
    return <Image source={{ uri: urls[0] }} style={[styles.carouselImage, { width: SCREEN_WIDTH }]} resizeMode="cover" />;
  }

  return (
    <View>
      <FlatList
        data={urls}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(_, i) => String(i)}
        renderItem={({ item }) => <Image source={{ uri: item }} style={[styles.carouselImage, { width: SCREEN_WIDTH }]} resizeMode="cover" />}
        onMomentumScrollEnd={(e) => { setActiveIdx(Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH)); }}
      />
      <View style={styles.carouselDots}>
        {urls.map((_, i) => <View key={i} style={[styles.carouselDot, { opacity: i === activeIdx ? 1 : 0.3, width: i === activeIdx ? 18 : 6 }]} />)}
      </View>
    </View>
  );
}

// ─── Text stack ───────────────────────────────────────────────────────────────

function TextStack({ blocks, creatorName }: { blocks: LocalBlock[]; creatorName: string }) {
  const colors = useColors();
  return (
    <View style={styles.textStack}>
      <Text style={styles.textQuoteMark}>"</Text>
      <View style={styles.textStackInner}>
        {blocks.map((block, i) => (
          <View key={block.id}>
            {i > 0 && <View style={[styles.textSeparator, { backgroundColor: colors.border }]} />}
            <Text style={[styles.textContent, { color: colors.foreground }]}>{block.text || "…"}</Text>
          </View>
        ))}
        <Text style={[styles.textFrom, { color: colors.mutedForeground }]}>— {creatorName}</Text>
      </View>
    </View>
  );
}

// ─── Main preview screen ──────────────────────────────────────────────────────

export default function CreatorPreviewScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { tourId, tourCode, returnToWaiting, archiveMode } = useLocalSearchParams<{
    tourId: string;
    tourCode: string;
    returnToWaiting?: string;
    archiveMode?: string;
  }>();
  const id = parseInt(tourId ?? "0", 10);

  const { data: tour, isLoading, isError } = useGetTour(id);
  const publishMutation = usePublishTour();
  const { setSoundtrackUrl } = useSoundtrack();

  const sortedWaypoints = useMemo(
    () => [...(tour?.waypoints ?? [])].sort((a, b) => a.orderIndex - b.orderIndex),
    [tour?.waypoints],
  );

  const [waypointIndex, setWaypointIndex] = useState(0);
  const [navState, setNavState] = useState<NavState>("navigating");
  const [isComplete, setIsComplete] = useState(false);

  // GPS state — optional, used for real compass/minimap but not required
  const [currentPos, setCurrentPos] = useState<{ lat: number; lng: number } | null>(null);
  const [heading, setHeading] = useState(0);
  const [locationGranted, setLocationGranted] = useState<boolean | null>(null);
  const [isCameraMode, setIsCameraMode] = useState(false);

  const revealAnim = useRef(new Animated.Value(0)).current;
  const revealTranslateY = revealAnim.interpolate({ inputRange: [0, 1], outputRange: [32, 0] });
  const posWatcher = useRef<Location.LocationSubscription | null>(null);
  const headingWatcher = useRef<Location.LocationSubscription | null>(null);

  const paddingTop = Platform.OS === "web" ? 67 : insets.top;
  const paddingBottom = Platform.OS === "web" ? 34 : insets.bottom + 16;

  // Soundtrack
  useEffect(() => {
    const raw = tour?.soundtrackUrl;
    if (raw) {
      const playUrl = raw.startsWith("http://") || raw.startsWith("https://") ? raw : getMediaServingUrl(raw);
      setSoundtrackUrl(
        playUrl,
        tour?.soundtrackStartMs ?? null,
        tour?.soundtrackEndMs ?? null,
      );
    } else {
      setSoundtrackUrl(null);
    }
    return () => { setSoundtrackUrl(null); };
  }, [tour?.soundtrackUrl, tour?.soundtrackStartMs, tour?.soundtrackEndMs]);

  // Optional GPS — enrich compass/minimap but not required for preview
  useEffect(() => {
    if (Platform.OS === "web") { setLocationGranted(false); return; }
    let active = true;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (!active) return;
      if (status !== "granted") { setLocationGranted(false); return; }
      setLocationGranted(true);

      posWatcher.current = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 1000, distanceInterval: 2 },
        (loc) => {
          if (!active) return;
          setCurrentPos({ lat: loc.coords.latitude, lng: loc.coords.longitude });
        }
      );
      headingWatcher.current = await Location.watchHeadingAsync((hdg) => {
        if (!active) return;
        setHeading(hdg.trueHeading >= 0 ? hdg.trueHeading : hdg.magHeading);
      });
    })();
    return () => {
      active = false;
      posWatcher.current?.remove();
      headingWatcher.current?.remove();
    };
  }, []);

  // ── Loading / error ──────────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} size="large" />
        <Text style={[styles.loadingText, { color: colors.mutedForeground }]}>Loading your memory…</Text>
      </View>
    );
  }

  if (isError || !tour) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Feather name="alert-circle" size={32} color={colors.mutedForeground} />
        <Text style={[styles.loadingText, { color: colors.mutedForeground }]}>Could not load memory.</Text>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={[styles.backLink, { color: colors.primary }]}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const currentWaypoint = sortedWaypoints[waypointIndex];
  const isLastWaypoint = waypointIndex === sortedWaypoints.length - 1;

  // ── Derived navigation values ────────────────────────────────────────────────

  const waypointTarget = currentWaypoint
    ? { latitude: currentWaypoint.latitude, longitude: currentWaypoint.longitude }
    : { latitude: 0, longitude: 0 };

  const bearing = currentPos && currentWaypoint
    ? calculateBearing(currentPos, { lat: currentWaypoint.latitude, lng: currentWaypoint.longitude })
    : 0;

  const distance = currentPos && currentWaypoint
    ? calculateDistance(currentPos, { lat: currentWaypoint.latitude, lng: currentWaypoint.longitude })
    : null;

  // KEY DIFFERENCE: creator is always assumed to be "here"
  const isNearby = true;

  const cameraActive = isCameraMode && locationGranted === true;

  // ── Handlers ─────────────────────────────────────────────────────────────────

  function handleArrived() {
    setNavState("revealed");
    revealAnim.setValue(0);
    Animated.spring(revealAnim, { toValue: 1, useNativeDriver: true, tension: 70, friction: 12 }).start();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }

  function handleNext() {
    if (isLastWaypoint) {
      setIsComplete(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      setWaypointIndex((i) => i + 1);
      setNavState("navigating");
      revealAnim.setValue(0);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
  }

  function handleEdit() {
    router.back();
  }

  function handleApprove() {
    publishMutation.mutate(
      { id },
      {
        onSuccess: () => {
          router.replace({
            pathname: "/(tabs)/create/waiting",
            params: { tourCode, tourId: String(id) },
          });
        },
        onError: () => {
          Alert.alert("Error", "Could not approve this memory. Please try again.");
        },
      }
    );
  }

  // ── Completion screen ─────────────────────────────────────────────────────────

  if (isComplete || !currentWaypoint) {
    return (
      <LinearGradient
        colors={["#0D0408", "#1A0810", "#2D1020"]}
        style={[styles.completeContainer, { paddingTop: paddingTop + 16, paddingBottom }]}
      >
        <SoundtrackPill style={styles.completeTrackPill} />

        <View style={styles.completeContent}>
          <Text style={styles.completeStar}>✦</Text>
          <Text style={styles.completeTitle}>Preview Complete</Text>
          <Text style={styles.completeSub}>
            You've experienced exactly what{"\n"}
            <Text style={styles.completeSubBold}>{tour.creatorName}</Text>'s recipient will feel.
          </Text>

          <ScrollView style={styles.summaryScroll} contentContainerStyle={styles.summaryScrollContent} showsVerticalScrollIndicator={false}>
            {sortedWaypoints.map((wp, i) => {
              const blocks = getEffectiveStoryBlocks(wp);
              return (
                <View key={wp.id} style={styles.summaryCard}>
                  <View style={[styles.summaryNum, { backgroundColor: i === 0 ? "#34C759" : i === sortedWaypoints.length - 1 ? "#E84855" : "#FF9F1C" }]}>
                    <Text style={styles.summaryNumText}>{i + 1}</Text>
                  </View>
                  <View style={styles.summaryCardText}>
                    <Text style={styles.summaryWpTitle} numberOfLines={1}>{wp.title}</Text>
                    <Text style={styles.summaryWpBlocks}>{blocks.length} moment{blocks.length !== 1 ? "s" : ""}</Text>
                  </View>
                  <Feather name="check" size={14} color="rgba(255,255,255,0.35)" />
                </View>
              );
            })}
          </ScrollView>
        </View>

        <View style={styles.completeCTAs}>
          {archiveMode === "true" ? (
            <TouchableOpacity style={styles.editBtn} onPress={handleEdit} activeOpacity={0.75}>
              <Feather name="arrow-left" size={16} color="rgba(255,255,255,0.65)" />
              <Text style={styles.editBtnText}>Back to Archive</Text>
            </TouchableOpacity>
          ) : (
            <>
              <TouchableOpacity
                style={[styles.approveBtn, publishMutation.isPending && { opacity: 0.7 }]}
                onPress={handleApprove}
                disabled={publishMutation.isPending}
                activeOpacity={0.85}
              >
                {publishMutation.isPending ? (
                  <ActivityIndicator color="#1A0508" size="small" />
                ) : (
                  <>
                    <Feather name="send" size={18} color="#1A0508" />
                    <Text style={styles.approveBtnText}>
                      {returnToWaiting === "true" ? "Re-approve & Release" : "Approve & Release"}
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity style={styles.editBtn} onPress={handleEdit} activeOpacity={0.75}>
                <Feather name="edit-2" size={16} color="rgba(255,255,255,0.65)" />
                <Text style={styles.editBtnText}>Continue Editing</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </LinearGradient>
    );
  }

  const storyBlocks = getEffectiveStoryBlocks(currentWaypoint);
  const groups = groupBlocks(storyBlocks);

  // ── Main navigation screen ────────────────────────────────────────────────────

  return (
    <View style={[styles.container, { backgroundColor: cameraActive ? "#000" : colors.background }]}>

      {/* Camera immersion — full overlay, handles both nav and memory phases */}
      {cameraActive && (
        <CameraImmersionView
          bearing={bearing}
          heading={heading}
          distance={distance}
          destinationTitle={currentWaypoint.title}
          isNearby={isNearby}
          onArrived={handleArrived}
          isArrived={navState === "revealed"}
          storyBlocks={storyBlocks as Array<{ id: string; type: "text" | "image" | "audio" | "video"; text?: string; url?: string }>}
          onReadyForNext={handleNext}
          isLastWaypoint={isLastWaypoint}
          waypointIndex={waypointIndex}
          totalWaypoints={sortedWaypoints.length}
          currentPos={currentPos}
          waypointTarget={waypointTarget}
          paddingTop={paddingTop}
          paddingBottom={paddingBottom}
          creatorName={tour.creatorName}
        />
      )}

      {/* Floating soundtrack controls */}
      <SoundtrackPill style={{ position: "absolute", top: paddingTop + 52, right: 16, zIndex: 100 }} />

      {/* ── Header ── */}
      <View
        style={[
          styles.header,
          {
            paddingTop: paddingTop + 10,
            borderBottomColor: cameraActive ? "transparent" : colors.border,
            backgroundColor: cameraActive ? "transparent" : colors.background,
          },
        ]}
      >
        <TouchableOpacity onPress={handleEdit} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
          <Feather name="x" size={20} color={cameraActive ? "rgba(255,255,255,0.8)" : colors.mutedForeground} />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <View style={styles.headerTitleRow}>
            <Text style={[styles.headerTitle, { color: cameraActive ? "#fff" : colors.foreground }]} numberOfLines={1}>
              {tour.title}
            </Text>
            {/* Subtle preview badge — inline, never overlaps */}
            <View style={styles.previewBadge}>
              <Text style={styles.previewBadgeText}>preview</Text>
            </View>
          </View>
          <View style={styles.progressPillsRow}>
            {sortedWaypoints.map((_, i) => (
              <View
                key={i}
                style={[
                  styles.progressPill,
                  {
                    backgroundColor:
                      i < waypointIndex ? colors.success
                      : i === waypointIndex ? colors.primary
                      : cameraActive ? "rgba(255,255,255,0.28)" : colors.border,
                    flex: i === waypointIndex ? 2 : 1,
                  },
                ]}
              />
            ))}
          </View>
        </View>

        {/* Right cluster: guide trigger + view toggle */}
        <View style={styles.headerRight}>
          <InlineGuideButton
            screenKey={cameraActive ? "preview-camera" : "preview"}
          />
          <TouchableOpacity
            style={[
              styles.viewToggle,
              {
                backgroundColor: cameraActive ? "rgba(255,255,255,0.16)" : colors.secondary,
                borderColor: cameraActive ? "rgba(255,255,255,0.22)" : colors.border,
              },
            ]}
            onPress={() => setIsCameraMode((v) => !v)}
            activeOpacity={0.75}
          >
            <Feather name={isCameraMode ? "map" : "camera"} size={13} color={cameraActive ? "#fff" : colors.foreground} />
            <Text style={[styles.viewToggleText, { color: cameraActive ? "#fff" : colors.foreground }]}>
              {isCameraMode ? "Map" : "Camera"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ── Navigation state — standard map view ── */}
      {navState === "navigating" && !isCameraMode && (
        <View style={styles.navBody}>
          {/* MiniMap always shown in preview — centered on stop since no GPS needed */}
          <MiniMap
            currentPos={currentPos}
            target={waypointTarget}
            style={styles.miniMap}
          />

          <View style={styles.destinationBlock}>
            <Text style={[styles.headingLabel, { color: colors.mutedForeground }]}>HEADING TO</Text>
            <Text style={[styles.destinationName, { color: colors.foreground }]} numberOfLines={2}>
              {currentWaypoint.title}
            </Text>
            {/* Distance pill — only if we have real GPS */}
            {distance !== null && (
              <View style={[styles.distancePill, { backgroundColor: colors.secondary }]}>
                <Feather name="navigation" size={12} color={colors.primary} />
                <Text style={[styles.distanceText, { color: colors.primary }]}>
                  {distance < 1000 ? `${Math.round(distance)} m away` : `${(distance / 1000).toFixed(1)} km away`}
                </Text>
              </View>
            )}
          </View>

          {/* Compass — uses real GPS if available, simulated (bearing=0) otherwise */}
          <CompassArrow bearing={bearing} heading={heading} distance={distance} />

          {/* "I'm Here!" is ALWAYS enabled in preview — no proximity check */}
          <TouchableOpacity
            style={[styles.arrivedBtn, { backgroundColor: colors.primary, shadowColor: colors.primary }]}
            onPress={handleArrived}
            activeOpacity={0.85}
          >
            <Feather name="map-pin" size={19} color="#fff" />
            <Text style={[styles.arrivedText, { color: "#fff" }]}>I'm Here!</Text>
          </TouchableOpacity>

          <Text style={[styles.navCredit, { color: colors.mutedForeground, paddingBottom: paddingBottom + 4 }]}>
            A memory crafted by {tour.creatorName}
          </Text>
        </View>
      )}

      {/* ── Revealed state — standard scroll (suppressed when camera handles it) ── */}
      {navState === "revealed" && !cameraActive && (
        <>
          <View style={[styles.revealHeader, { borderBottomColor: colors.border }]}>
            <Text style={[styles.revealMemoryNum, { color: colors.primary }]}>
              Memory {waypointIndex + 1} of {sortedWaypoints.length}
            </Text>
            <Text style={[styles.revealTitle, { color: colors.foreground }]}>
              {currentWaypoint.title}
            </Text>
          </View>

          <Animated.View style={[styles.revealStream, { opacity: revealAnim, transform: [{ translateY: revealTranslateY }] }]}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.revealStreamContent}>
              {groups.map((group, gi) => {
                if (group.kind === "text") {
                  return <TextStack key={gi} blocks={group.blocks} creatorName={tour.creatorName} />;
                }
                if (group.kind === "imageCarousel") {
                  const urls = group.blocks.map((b) => (b.url ? getMediaServingUrl(b.url) : "")).filter(Boolean);
                  return <ImageCarousel key={gi} blocks={group.blocks} urls={urls} />;
                }
                if (group.kind === "audio" && group.block.url) {
                  return <AudioPlayer key={gi} url={getMediaServingUrl(group.block.url)} />;
                }
                if (group.kind === "video" && group.block.url) {
                  return <VideoPlayer key={gi} url={getMediaServingUrl(group.block.url)} />;
                }
                return null;
              })}
              <View style={{ height: 20 }} />
            </ScrollView>
          </Animated.View>

          <View style={[styles.revealFooter, { paddingBottom, borderTopColor: colors.border }]}>
            <TouchableOpacity
              style={[styles.nextStopBtn, { backgroundColor: colors.primary, shadowColor: colors.primary }]}
              onPress={handleNext}
              activeOpacity={0.85}
            >
              <Text style={styles.nextStopText}>
                {isLastWaypoint ? "Complete Journey" : "Next Stop"}
              </Text>
              <Feather name={isLastWaypoint ? "heart" : "arrow-right"} size={19} color="#fff" />
            </TouchableOpacity>
          </View>
        </>
      )}
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 },
  loadingText: { fontSize: 15, fontFamily: "Inter_400Regular" },
  backLink: { fontSize: 15, fontFamily: "Inter_600SemiBold", marginTop: 8 },

  // Header
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  headerCenter: { flex: 1, gap: 6 },
  headerTitleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  headerTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold", flexShrink: 1 },
  previewBadge: {
    backgroundColor: "rgba(232,72,85,0.10)",
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: 0.5,
    borderColor: "rgba(232,72,85,0.25)",
    flexShrink: 0,
  },
  previewBadgeText: {
    fontSize: 9,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 0.8,
    color: "#E84855",
    opacity: 0.75,
  },
  progressPillsRow: { flexDirection: "row", gap: 3, height: 4 },
  progressPill: { height: 4, borderRadius: 2 },
  headerRight: { flexDirection: "row", alignItems: "center", gap: 8 },

  // Camera / Map toggle pill
  viewToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 20,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderWidth: 0.5,
  },
  viewToggleText: { fontSize: 12, fontFamily: "Inter_600SemiBold", letterSpacing: 0.2 },

  // Navigation state
  navBody: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 16,
    gap: 18,
  },
  miniMap: {
    width: "100%",
    height: 160,
    borderRadius: 18,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  destinationBlock: { alignItems: "center", gap: 6 },
  headingLabel: { fontSize: 10, fontFamily: "Inter_600SemiBold", letterSpacing: 2 },
  destinationName: { fontSize: 24, fontFamily: "Inter_700Bold", textAlign: "center" },
  distancePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginTop: 2,
  },
  distanceText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  arrivedBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
    paddingVertical: 18,
    paddingHorizontal: 32,
    gap: 8,
    width: "100%",
    shadowOpacity: 0.3,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
  arrivedText: { fontSize: 17, fontFamily: "Inter_600SemiBold" },
  navCredit: { fontSize: 12, fontFamily: "Inter_400Regular" },

  // Reveal state
  revealHeader: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 3,
  },
  revealMemoryNum: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 1.5,
    textTransform: "uppercase",
  },
  revealTitle: { fontSize: 22, fontFamily: "Inter_700Bold" },
  revealStream: { flex: 1 },
  revealStreamContent: { paddingBottom: 16 },
  revealFooter: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  nextStopBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
    paddingVertical: 16,
    gap: 8,
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  nextStopText: { fontSize: 17, fontFamily: "Inter_600SemiBold", color: "#fff" },

  // Text stack
  textStack: { paddingHorizontal: 20, paddingVertical: 20, position: "relative" },
  textQuoteMark: {
    fontSize: 72,
    color: "#E84855",
    opacity: 0.2,
    fontFamily: "Inter_700Bold",
    lineHeight: 72,
    marginBottom: -20,
    marginLeft: -4,
  },
  textStackInner: { gap: 12 },
  textSeparator: { height: 1, marginVertical: 4 },
  textContent: { fontSize: 19, fontFamily: "Inter_400Regular", lineHeight: 30, letterSpacing: 0.2 },
  textFrom: { fontSize: 14, fontFamily: "Inter_500Medium", marginTop: 8, opacity: 0.6 },

  // Image carousel
  carouselImage: { height: 300 },
  carouselDots: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 5,
    paddingVertical: 10,
  },
  carouselDot: { height: 6, borderRadius: 3, backgroundColor: "#E84855" },

  // Audio player
  audioCard: {
    marginHorizontal: 20,
    marginVertical: 8,
    backgroundColor: "#FFF0EE",
    borderRadius: 20,
    padding: 20,
    gap: 10,
  },
  waveformRow: { flexDirection: "row", alignItems: "center", gap: 2, height: 40 },
  waveBar: { flex: 1, borderRadius: 2, minWidth: 2 },
  audioLabel: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: "#E84855" },
  scrubberTrack: { height: 32, justifyContent: "center", position: "relative" },
  scrubberBg: { position: "absolute", left: 0, right: 0, height: 3, borderRadius: 2, backgroundColor: "rgba(232,72,85,0.15)" },
  scrubberFill: { position: "absolute", left: 0, height: 3, borderRadius: 2, backgroundColor: "#E84855" },
  scrubberThumb: {
    position: "absolute",
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: "#E84855",
    top: 9,
    marginLeft: -7,
    shadowColor: "#E84855",
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 2,
  },
  timeRow: { flexDirection: "row", justifyContent: "space-between" },
  timeText: { fontSize: 12, fontFamily: "Inter_400Regular", color: "rgba(232,72,85,0.6)" },
  audioControls: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 28, marginTop: 4 },
  playPauseBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#E84855",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#E84855",
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  skipWrap: { flexDirection: "row", alignItems: "center", gap: 3 },
  skipLabel: { fontSize: 11, fontFamily: "Inter_600SemiBold", color: "rgba(232,72,85,0.65)" },
  audioError: { fontSize: 13, color: "#E84855", textAlign: "center" },

  // Video
  videoWrap: {
    marginHorizontal: 20,
    marginVertical: 8,
    height: 220,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: "#000",
  },
  videoInner: { width: "100%", height: "100%" },

  // Completion screen
  completeContainer: { flex: 1, paddingHorizontal: 28 },
  completeTrackPill: { position: "absolute", top: 56, right: 20, zIndex: 10 },
  completeContent: { flex: 1, justifyContent: "center", gap: 20 },
  completeStar: { fontSize: 40, color: "#E84855", textAlign: "center" },
  completeTitle: { fontSize: 34, fontFamily: "Inter_700Bold", color: "#fff", textAlign: "center" },
  completeSub: { fontSize: 16, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.7)", textAlign: "center", lineHeight: 26 },
  completeSubBold: { fontFamily: "Inter_700Bold" },
  summaryScroll: { maxHeight: 200 },
  summaryScrollContent: { gap: 8 },
  summaryCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  summaryNum: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  summaryNumText: { fontSize: 12, fontFamily: "Inter_700Bold", color: "#fff" },
  summaryCardText: { flex: 1 },
  summaryWpTitle: { fontSize: 14, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.9)" },
  summaryWpBlocks: { fontSize: 12, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.4)" },

  completeCTAs: { gap: 10, marginTop: 8 },
  approveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    borderRadius: 18,
    paddingVertical: 18,
    backgroundColor: "#FFFDF5",
    shadowColor: "#FF9F1C",
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  approveBtnText: { fontSize: 18, fontFamily: "Inter_700Bold", color: "#1A0508", letterSpacing: -0.3 },
  editBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 16,
    paddingVertical: 15,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
  },
  editBtnText: { fontSize: 16, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.65)" },
});
