import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  FlatList,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { captureRef } from "react-native-view-shot";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Audio, Video, ResizeMode } from "expo-av";
import { useLockTour, useRecordReceivedJourney } from "@workspace/api-client-react";
import type { Waypoint } from "@workspace/api-client-react";
import { useAuth } from "@/context/AuthContext";

import { CompassArrow } from "@/components/CompassArrow";
import { CameraImmersionView } from "@/components/CameraImmersionView";
import MiniMap from "@/components/MiniMap";
import { SoundtrackPill } from "@/components/SoundtrackPill";
import { useTour } from "@/context/TourContext";
import { useSoundtrack } from "@/context/SoundtrackContext";

import { getMediaServingUrl } from "@/utils/uploadMedia";
import { generateMemoirHtml } from "@/utils/memoir";
import { ScrapbookMemoir } from "@/components/ScrapbookMemoir";
import { RecapModal } from "@/components/RecapModal";
import { InlineGuideButton } from "@/components/LumoraGuide";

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
      while (i + 1 < blocks.length && blocks[i + 1].type === "image") {
        i++;
        imgs.push(blocks[i]);
      }
      groups.push({ kind: "imageCarousel", blocks: imgs });
    } else if (b.type === "text") {
      const texts = [b];
      while (i + 1 < blocks.length && blocks[i + 1].type === "text") {
        i++;
        texts.push(blocks[i]);
      }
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

// ─── Waveform data (deterministic decorative bars) ────────────────────────
const WAVE_HEIGHTS = Array.from({ length: 32 }, (_, i) => {
  const t = i / 32;
  return 5 + Math.abs(Math.sin(t * Math.PI * 3.7 + 0.6) * 24 + Math.cos(t * Math.PI * 8.1) * 8);
});

// ─── Audio player with scrubber ───────────────────────────────────────────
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

  // Eager load on mount so scrubbing/seeking works before first play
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
            if (status.didJustFinish) { setIsPlaying(false); }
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

  // Duck background soundtrack while voice memo plays
  useEffect(() => {
    if (isPlaying) duck();
    else unduck();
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
      if (isPlaying) {
        await s.pauseAsync();
      } else {
        if (durationMs > 0 && positionMs >= durationMs - 200) await s.setPositionAsync(0);
        await s.playAsync();
      }
    } catch { setErrorMsg("Could not play audio"); }
  }

  async function handleRestart() {
    const s = soundRef.current;
    if (!s) return;
    await s.setPositionAsync(0).catch(() => {});
    await s.playAsync().catch(() => {});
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
      {/* Waveform visualization */}
      <View style={styles.waveformRow}>
        {WAVE_HEIGHTS.map((h, i) => (
          <View
            key={i}
            style={[
              styles.waveBar,
              {
                height: h,
                backgroundColor:
                  i / WAVE_HEIGHTS.length < progress
                    ? "#E84855"
                    : "rgba(232,72,85,0.18)",
              },
            ]}
          />
        ))}
      </View>

      <Text style={styles.audioLabel}>Voice memory</Text>

      {/* Scrubber track */}
      <TouchableOpacity
        onPress={(e) => handleSeek(e.nativeEvent.locationX)}
        style={styles.scrubberTrack}
        onLayout={(e) => { barWidth.current = e.nativeEvent.layout.width; }}
        activeOpacity={1}
      >
        <View style={styles.scrubberBg} />
        <View style={[styles.scrubberFill, { width: `${progress * 100}%` as `${number}%` }]} />
        <View
          style={[
            styles.scrubberThumb,
            { left: `${Math.max(0, Math.min(96, progress * 100))}%` as `${number}%` },
          ]}
        />
      </TouchableOpacity>

      {/* Time */}
      <View style={styles.timeRow}>
        <Text style={styles.timeText}>{fmt(positionMs)}</Text>
        <Text style={styles.timeText}>{durationMs > 0 ? fmt(durationMs) : "–:––"}</Text>
      </View>

      {/* Controls */}
      <View style={styles.audioControls}>
        <TouchableOpacity onPress={() => skip(-15000)} hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}>
          <View style={styles.skipWrap}>
            <Feather name="rotate-ccw" size={15} color="rgba(232,72,85,0.65)" />
            <Text style={styles.skipLabel}>15</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity style={styles.playPauseBtn} onPress={togglePlay} disabled={isLoading}>
          {isLoading
            ? <ActivityIndicator color="#fff" size="small" />
            : <Feather name={isPlaying ? "pause" : "play"} size={20} color="#fff" />}
        </TouchableOpacity>
        <TouchableOpacity onPress={() => skip(15000)} hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}>
          <View style={styles.skipWrap}>
            <Text style={styles.skipLabel}>15</Text>
            <Feather name="rotate-cw" size={15} color="rgba(232,72,85,0.65)" />
          </View>
        </TouchableOpacity>
      </View>

      {errorMsg && <Text style={styles.audioError}>{errorMsg}</Text>}
    </View>
  );
}

// ─── Video player ─────────────────────────────────────────────────────────
function VideoPlayer({ url }: { url: string }) {
  const { duck, unduck } = useSoundtrack();
  const [isVidPlaying, setIsVidPlaying] = useState(false);

  useEffect(() => {
    if (isVidPlaying) duck();
    else unduck();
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
        onPlaybackStatusUpdate={(s) => {
          if (s.isLoaded) setIsVidPlaying(s.isPlaying ?? false);
        }}
      />
    </View>
  );
}

// ─── Image carousel ───────────────────────────────────────────────────────
function ImageCarousel({ blocks, urls }: { blocks: LocalBlock[]; urls: string[] }) {
  const [activeIdx, setActiveIdx] = useState(0);

  if (blocks.length === 1) {
    return (
      <View style={styles.carouselWrap}>
        <Image
          source={{ uri: urls[0] }}
          style={[styles.carouselImage, { width: SCREEN_WIDTH - 32 }]}
          resizeMode="cover"
        />
      </View>
    );
  }

  return (
    <View style={styles.carouselWrap}>
      <FlatList
        data={urls}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(_, i) => String(i)}
        renderItem={({ item }) => (
          <Image
            source={{ uri: item }}
            style={[styles.carouselImage, { width: SCREEN_WIDTH - 32 }]}
            resizeMode="cover"
          />
        )}
        onMomentumScrollEnd={(e) => {
          setActiveIdx(Math.round(e.nativeEvent.contentOffset.x / (SCREEN_WIDTH - 32)));
        }}
      />
      <View style={styles.carouselDots}>
        {urls.map((_, i) => (
          <View
            key={i}
            style={[
              styles.carouselDot,
              { opacity: i === activeIdx ? 1 : 0.3, width: i === activeIdx ? 18 : 6 },
            ]}
          />
        ))}
      </View>
    </View>
  );
}

// ─── Text stack ───────────────────────────────────────────────────────────
function TextStack({ blocks, creatorName }: { blocks: LocalBlock[]; creatorName: string }) {
  return (
    <View style={styles.textStack}>
      <Text style={styles.textQuoteMark}>"</Text>
      <View style={styles.textStackInner}>
        {blocks.map((block, i) => (
          <View key={block.id}>
            {i > 0 && <View style={[styles.textSeparator, { backgroundColor: "rgba(232,72,85,0.14)" }]} />}
            <Text style={styles.textContent}>
              {block.text || "…"}
            </Text>
          </View>
        ))}
        <Text style={styles.textFrom}>— {creatorName}</Text>
      </View>
    </View>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────
export default function NavigateScreen() {
  const insets = useSafeAreaInsets();
  const { receivedTour } = useTour();

  const lockTour = useLockTour();
  const recordReceived = useRecordReceivedJourney();
  const hasLockedRef = useRef(false);
  const hasRecordedRef = useRef(false);
  const { token } = useAuth();
  const { setSoundtrackUrl } = useSoundtrack();

  useEffect(() => {
    if (receivedTour?.id && !hasLockedRef.current) {
      hasLockedRef.current = true;
      lockTour.mutate({ id: receivedTour.id });
    }
    // Record that this user received/started the journey (only when authenticated)
    if (receivedTour?.id && token && !hasRecordedRef.current) {
      hasRecordedRef.current = true;
      recordReceived.mutate({ tourId: receivedTour.id, data: { isCompleted: false } });
    }
  }, [receivedTour, token]);

  // Load / unload the background soundtrack.
  // Built-in tracks store a full https:// URL; uploaded files store an objectPath (/objects/...).
  useEffect(() => {
    const raw = receivedTour?.soundtrackUrl;
    if (raw) {
      const playUrl = (raw.startsWith("http://") || raw.startsWith("https://"))
        ? raw
        : getMediaServingUrl(raw);
      setSoundtrackUrl(
        playUrl,
        receivedTour?.soundtrackStartMs ?? null,
        receivedTour?.soundtrackEndMs ?? null,
      );
    } else {
      setSoundtrackUrl(null);
    }
    return () => { setSoundtrackUrl(null); };
  }, [receivedTour?.soundtrackUrl, receivedTour?.soundtrackStartMs, receivedTour?.soundtrackEndMs]);

  const { openRecap } = useLocalSearchParams<{ openRecap?: string }>();

  const [waypointIndex, setWaypointIndex] = useState(0);
  const [navState, setNavState] = useState<NavState>("navigating");
  const [isComplete, setIsComplete] = useState(openRecap === "true");
  const [showRecap, setShowRecap] = useState(openRecap === "true");
  const [generatingMemoir, setGeneratingMemoir] = useState(false);
  const [generatingImage, setGeneratingImage] = useState(false);
  const scrapbookRef = useRef<View>(null);

  const [currentPos, setCurrentPos] = useState<{ lat: number; lng: number } | null>(null);
  const [heading, setHeading] = useState(0);
  const [locationGranted, setLocationGranted] = useState<boolean | null>(null);
  const [isCameraMode, setIsCameraMode] = useState(false);

  const revealAnim = useRef(new Animated.Value(0)).current;
  const revealTranslateY = revealAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [32, 0],
  });
  const posWatcher = useRef<Location.LocationSubscription | null>(null);
  const headingWatcher = useRef<Location.LocationSubscription | null>(null);
  const routeCoordsRef = useRef<Array<{ lat: number; lng: number }>>([]);
  const totalDistanceRef = useRef(0);
  const lastPosRef = useRef<{ lat: number; lng: number } | null>(null);

  const paddingTop = Platform.OS === "web" ? 67 : insets.top;
  const paddingBottom = Platform.OS === "web" ? 34 : insets.bottom + 16;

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
          const newPos = { lat: loc.coords.latitude, lng: loc.coords.longitude };
          if (lastPosRef.current) totalDistanceRef.current += calculateDistance(lastPosRef.current, newPos);
          lastPosRef.current = newPos;
          routeCoordsRef.current.push(newPos);
          setCurrentPos(newPos);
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

  if (!receivedTour) {
    return (
      <View style={[styles.center, { backgroundColor: "#0A0205" }]}>
        <Text style={[styles.errorText, { color: "rgba(255,255,255,0.45)" }]}>
          No memory loaded. Please go back and enter a code.
        </Text>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={[styles.backLink, { color: "#E84855" }]}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const sortedWaypoints: Waypoint[] = [...receivedTour.waypoints].sort(
    (a, b) => a.orderIndex - b.orderIndex
  );

  async function handleSaveMemoir() {
    try {
      setGeneratingMemoir(true);
      const html = generateMemoirHtml({
        tour: receivedTour!,
        waypoints: sortedWaypoints,
        routeCoords: routeCoordsRef.current,
        totalDistanceMeters: totalDistanceRef.current,
      });
      const { uri } = await Print.printToFileAsync({ html, base64: false });
      await Sharing.shareAsync(uri, {
        mimeType: "application/pdf",
        dialogTitle: `${receivedTour!.title} — Memory`,
        UTI: "com.adobe.pdf",
      });
    } catch {
      Alert.alert("Error", "Could not create your memoir. Please try again.");
    } finally {
      setGeneratingMemoir(false);
    }
  }

  async function handleSaveImage() {
    setGeneratingImage(true);
    // Give extra time for network images (polaroids) to fully decode — especially with many stops
    await new Promise((r) => setTimeout(r, 5500));
    try {
      const uri = await captureRef(scrapbookRef, {
        format: "jpg",
        quality: 0.82,
        result: "tmpfile",
      });
      await Sharing.shareAsync(uri, {
        mimeType: "image/jpeg",
        dialogTitle: `${receivedTour!.title} — Scrapbook`,
        UTI: "public.jpeg",
      });
    } catch {
      Alert.alert("Error", "Could not create your scrapbook image. Please try again.");
    } finally {
      setGeneratingImage(false);
    }
  }

  if (isComplete) {
    return (
      <LinearGradient
        colors={["#1A0508", "#3D1020", "#E84855"]}
        style={[styles.completeContainer, { paddingTop: paddingTop + 24, paddingBottom }]}
      >
        {/* ── Image-capture modal with hidden scrapbook ── */}
        <Modal
          visible={generatingImage}
          transparent={false}
          animationType="fade"
          statusBarTranslucent
        >
          <View style={{ flex: 1, backgroundColor: "#0D0D0D" }}>
            {/* ScrapbookMemoir renders at near-zero opacity for capture */}
            <ScrollView
              style={{ flex: 1, opacity: 0.02 }}
              bounces={false}
              scrollEnabled={false}
            >
              <ScrapbookMemoir
                ref={scrapbookRef}
                tour={receivedTour}
                waypoints={sortedWaypoints}
                totalDistanceMeters={totalDistanceRef.current}
              />
            </ScrollView>
            {/* Loading overlay on top */}
            <View style={styles.captureOverlay}>
              <View style={styles.capturePill}>
                <ActivityIndicator color="#E84855" size="large" />
                <Text style={styles.captureTitle}>Crafting your scrapbook…</Text>
                <Text style={styles.captureSub}>
                  Gathering memories &amp; photos
                </Text>
              </View>
            </View>
          </View>
        </Modal>

        <View style={styles.completeContent}>
          <Text style={styles.completeHeart}>✦</Text>
          <Text style={styles.completeTitle}>
            Journey Complete
          </Text>
          <Text style={styles.completeSub}>
            All {sortedWaypoints.length} memories of{" "}
            <Text style={{ fontFamily: "Inter_700Bold" }}>{receivedTour.title}</Text>
            {" "}experienced{"\n"}crafted by{" "}
            <Text style={{ fontFamily: "Inter_700Bold" }}>{receivedTour.creatorName}</Text>
          </Text>

          <ScrollView
            style={styles.summaryCards}
            showsVerticalScrollIndicator={false}
          >
            {sortedWaypoints.map((wp, i) => {
              const blocks = getEffectiveStoryBlocks(wp);
              return (
                <View key={wp.id} style={[styles.summaryCard, i < sortedWaypoints.length - 1 && { marginBottom: 8 }]}>
                  <View style={[styles.summaryNum, { backgroundColor: i === 0 ? "#34C759" : i === sortedWaypoints.length - 1 ? "#E84855" : "#FF9F1C" }]}>
                    <Text style={styles.summaryNumText}>{i + 1}</Text>
                  </View>
                  <Text style={styles.summaryWpTitle} numberOfLines={1}>{wp.title}</Text>
                  <Text style={styles.summaryWpCount}>{blocks.length}</Text>
                </View>
              );
            })}
          </ScrollView>
        </View>

        <View style={styles.completeButtons}>
          {/* Cinematic recap — primary CTA */}
          <TouchableOpacity
            style={styles.recapButton}
            onPress={() => setShowRecap(true)}
            disabled={generatingImage || generatingMemoir}
            activeOpacity={0.85}
          >
            <Feather name="film" size={18} color="#fff" />
            <Text style={styles.recapButtonText}>Create Recap</Text>
            <View style={styles.recapBadge}>
              <Text style={styles.recapBadgeText}>✦ New</Text>
            </View>
          </TouchableOpacity>

          {/* Save as Image */}
          <TouchableOpacity
            style={styles.imageButton}
            onPress={handleSaveImage}
            disabled={generatingImage || generatingMemoir}
            activeOpacity={0.85}
          >
            <Feather name="image" size={18} color="#1A0508" />
            <Text style={styles.imageButtonText}>Share as Image</Text>
            <View style={styles.imageButtonBadge}>
              <Text style={styles.imageButtonBadgeText}>★</Text>
            </View>
          </TouchableOpacity>

          {/* Save as PDF */}
          <TouchableOpacity
            style={styles.memoirButton}
            onPress={handleSaveMemoir}
            disabled={generatingMemoir || generatingImage}
            activeOpacity={0.85}
          >
            {generatingMemoir ? (
              <ActivityIndicator color="#E84855" size="small" />
            ) : (
              <>
                <Feather name="file-text" size={16} color="#E84855" />
                <Text style={styles.memoirButtonText}>Save as PDF</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.doneButton}
            onPress={() => { router.dismissAll(); router.replace("/(tabs)"); }}
            activeOpacity={0.85}
          >
            <Text style={styles.doneText}>Back to Home</Text>
          </TouchableOpacity>
        </View>

        {/* Cinematic recap modal */}
        <RecapModal
          visible={showRecap}
          onClose={() => setShowRecap(false)}
          tour={receivedTour}
        />
      </LinearGradient>
    );
  }

  const currentWaypoint = sortedWaypoints[waypointIndex];
  if (!currentWaypoint) return null;

  const storyBlocks = getEffectiveStoryBlocks(currentWaypoint);
  const isLastWaypoint = waypointIndex === sortedWaypoints.length - 1;

  const bearing = currentPos
    ? calculateBearing(currentPos, { lat: currentWaypoint.latitude, lng: currentWaypoint.longitude })
    : 0;
  const distance = currentPos
    ? calculateDistance(currentPos, { lat: currentWaypoint.latitude, lng: currentWaypoint.longitude })
    : null;
  const isNearby = distance !== null && distance < 50;

  function handleArrived() {
    setNavState("revealed");
    revealAnim.setValue(0);
    Animated.spring(revealAnim, { toValue: 1, useNativeDriver: true, tension: 70, friction: 12 }).start();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }

  function handleNext() {
    if (isLastWaypoint) {
      setIsComplete(true);
      setSoundtrackUrl(null); // stop journey soundtrack immediately on completion
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      // Mark the journey as completed in the library
      if (receivedTour?.id && token) {
        recordReceived.mutate({ tourId: receivedTour.id, data: { isCompleted: true } });
      }
    } else {
      setWaypointIndex((i) => i + 1);
      setNavState("navigating");
      revealAnim.setValue(0);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
  }

  const groups = groupBlocks(storyBlocks);

  const cameraActive = isCameraMode && locationGranted === true;

  return (
    <View style={[styles.container, { backgroundColor: cameraActive ? "#000" : "#0A0205" }]}>
      {/* ── Camera immersion — handles both nav AND memory phases ── */}
      {cameraActive && (
        <CameraImmersionView
          bearing={bearing}
          heading={heading}
          distance={distance}
          destinationTitle={currentWaypoint.title}
          locationRef={currentWaypoint.locationRef ?? undefined}
          isNearby={isNearby}
          onArrived={handleArrived}
          isArrived={navState === "revealed"}
          storyBlocks={storyBlocks as Array<{ id: string; type: "text" | "image" | "audio" | "video"; text?: string; url?: string }>}
          onReadyForNext={handleNext}
          isLastWaypoint={isLastWaypoint}
          waypointIndex={waypointIndex}
          totalWaypoints={sortedWaypoints.length}
          currentPos={currentPos}
          waypointTarget={{ latitude: currentWaypoint.latitude, longitude: currentWaypoint.longitude }}
          paddingTop={paddingTop}
          paddingBottom={paddingBottom}
          creatorName={receivedTour.creatorName}
        />
      )}

      {/* ── Floating soundtrack controls ── */}
      <SoundtrackPill
        style={{
          position: "absolute",
          top: paddingTop + 52,
          right: 16,
          zIndex: 100,
        }}
      />

      {/* ── Header ── */}
      <View
        style={[
          styles.header,
          {
            paddingTop: paddingTop + 10,
            borderBottomColor: cameraActive ? "transparent" : "rgba(255,255,255,0.07)",
            backgroundColor: cameraActive ? "transparent" : "#0A0205",
          },
        ]}
      >
        <TouchableOpacity
          onPress={() => router.back()}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Feather
            name="x"
            size={20}
            color="rgba(255,255,255,0.5)"
          />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Text
            style={[styles.headerTitle, { color: "#fff" }]}
            numberOfLines={1}
          >
            {receivedTour.title}
          </Text>
          <View style={styles.progressPillsRow}>
            {sortedWaypoints.map((_, i) => (
              <View
                key={i}
                style={[
                  styles.progressPill,
                  {
                    backgroundColor:
                      i < waypointIndex ? "rgba(52,199,89,0.65)"
                      : i === waypointIndex ? "#E84855"
                      : "rgba(255,255,255,0.15)",
                    flex: i === waypointIndex ? 2 : 1,
                  },
                ]}
              />
            ))}
          </View>
        </View>

        {/* Right cluster: guide trigger + view toggle — tucked together, never overlapping */}
        <View style={styles.headerRight}>
          <InlineGuideButton
            screenKey={cameraActive ? "navigate-camera" : "navigate"}
          />
          {locationGranted === true && (
            <TouchableOpacity
              style={[
                styles.viewToggle,
                {
                  backgroundColor: "rgba(255,255,255,0.08)",
                  borderColor: "rgba(255,255,255,0.14)",
                },
              ]}
              onPress={() => setIsCameraMode((v) => !v)}
              activeOpacity={0.75}
            >
              <Feather
                name={isCameraMode ? "map" : "camera"}
                size={13}
                color="rgba(255,255,255,0.75)"
              />
              <Text
                style={[
                  styles.viewToggleText,
                  { color: "rgba(255,255,255,0.75)" },
                ]}
              >
                {isCameraMode ? "Map" : "Camera"}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* ── Navigation state — standard map view ── */}
      {navState === "navigating" && !isCameraMode && (
        <View style={styles.navBody}>
          {locationGranted === true && (
            <MiniMap
              currentPos={currentPos}
              target={{ latitude: currentWaypoint.latitude, longitude: currentWaypoint.longitude }}
              style={styles.miniMap}
            />
          )}

          <View style={styles.destinationBlock}>
            <Text style={[styles.headingLabel, { color: "rgba(255,255,255,0.38)" }]}>
              HEADING TO
            </Text>
            {currentWaypoint.locationRef ? (
              <>
                <Text style={[styles.destinationName, { color: "#fff" }]} numberOfLines={2}>
                  {currentWaypoint.locationRef}
                </Text>
                <Text style={[styles.locationRefLabel, { color: "rgba(255,255,255,0.45)" }]} numberOfLines={1}>
                  {currentWaypoint.title}
                </Text>
              </>
            ) : (
              <Text style={[styles.destinationName, { color: "#fff" }]} numberOfLines={2}>
                {currentWaypoint.title}
              </Text>
            )}
            {distance !== null && (
              <View style={[styles.distancePill, { backgroundColor: "rgba(232,72,85,0.1)", borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(232,72,85,0.25)" }]}>
                <Feather name="navigation" size={12} color="#E84855" />
                <Text style={[styles.distanceText, { color: "#E84855" }]}>
                  {distance < 1000
                    ? `${Math.round(distance)} m away`
                    : `${(distance / 1000).toFixed(1)} km away`}
                </Text>
              </View>
            )}
          </View>

          {locationGranted === false ? (
            <View style={styles.locationDenied}>
              <Feather name="map-pin" size={32} color="rgba(255,255,255,0.28)" />
              <Text style={[styles.locationDeniedText, { color: "rgba(255,255,255,0.45)" }]}>
                Location access is required to navigate.{"\n"}Enable it in Settings.
              </Text>
            </View>
          ) : locationGranted === null ? (
            <View style={styles.center}>
              <ActivityIndicator color="#E84855" size="large" />
              <Text style={[styles.loadingText, { color: "rgba(255,255,255,0.45)" }]}>
                Finding your location…
              </Text>
            </View>
          ) : (
            <CompassArrow bearing={bearing} heading={heading} distance={distance} />
          )}

          <TouchableOpacity
            style={[
              styles.arrivedBtn,
              { backgroundColor: isNearby ? "#E84855" : "rgba(255,255,255,0.07)", shadowColor: "#E84855" },
            ]}
            onPress={handleArrived}
            disabled={!isNearby}
            activeOpacity={0.85}
          >
            <Feather name="map-pin" size={19} color={isNearby ? "#fff" : "rgba(255,255,255,0.3)"} />
            <Text style={[styles.arrivedText, { color: isNearby ? "#fff" : "rgba(255,255,255,0.3)" }]}>
              {isNearby ? "I'm Here!" : "Get closer to unlock"}
            </Text>
          </TouchableOpacity>

          <Text style={[styles.navCredit, { color: "rgba(255,255,255,0.3)", paddingBottom: paddingBottom + 4 }]}>
            A memory crafted by {receivedTour.creatorName}
          </Text>
        </View>
      )}

      {/* ── Revealed state — standard scroll (suppressed when camera handles it) ── */}
      {navState === "revealed" && !cameraActive && (
        <>
          {/* Stop header */}
          <View style={[styles.revealHeader, { borderBottomColor: "rgba(255,255,255,0.07)" }]}>
            <Text style={[styles.revealMemoryNum, { color: "#E84855" }]}>
              Memory {waypointIndex + 1} of {sortedWaypoints.length}
            </Text>
            <Text style={[styles.revealTitle, { color: "#fff" }]}>
              {currentWaypoint.title}
            </Text>
            {currentWaypoint.locationRef ? (
              <Text style={[styles.revealLocationRef, { color: "rgba(255,255,255,0.42)" }]} numberOfLines={1}>
                {currentWaypoint.locationRef}
              </Text>
            ) : null}
          </View>

          {/* Animated content stream */}
          <Animated.View
            style={[
              styles.revealStream,
              { opacity: revealAnim, transform: [{ translateY: revealTranslateY }] },
            ]}
          >
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.revealStreamContent}
            >
              {groups.map((group, gi) => {
                if (group.kind === "text") {
                  return (
                    <TextStack
                      key={gi}
                      blocks={group.blocks}
                      creatorName={receivedTour.creatorName}
                    />
                  );
                }
                if (group.kind === "imageCarousel") {
                  const urls = group.blocks
                    .map((b) => (b.url ? getMediaServingUrl(b.url) : ""))
                    .filter(Boolean);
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

          {/* Fixed "Next Stop" footer */}
          <View style={[styles.revealFooter, { paddingBottom, borderTopColor: "rgba(255,255,255,0.07)" }]}>
            <TouchableOpacity
              style={[styles.nextStopBtn, { backgroundColor: "#E84855", shadowColor: "#E84855" }]}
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

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 },
  errorText: { fontSize: 15, fontFamily: "Inter_400Regular", textAlign: "center" },
  backLink: { fontSize: 15, fontFamily: "Inter_600SemiBold", marginTop: 8 },
  loadingText: { fontSize: 15, fontFamily: "Inter_400Regular" },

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
  headerTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  progressPillsRow: { flexDirection: "row", gap: 3, height: 4 },
  progressPill: { height: 4, borderRadius: 2 },
  headerRight: { flexDirection: "row", alignItems: "center", gap: 8 },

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
  headingLabel: {
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 2,
  },
  destinationName: { fontSize: 24, fontFamily: "Inter_700Bold", textAlign: "center" },
  locationRefLabel: { fontSize: 12, fontFamily: "Inter_400Regular", letterSpacing: 0.3, textAlign: "center" },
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
  locationDenied: { alignItems: "center", gap: 10, padding: 20 },
  locationDeniedText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 22,
  },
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
  viewToggleText: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 0.2,
  },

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
  revealLocationRef: { fontSize: 12, fontFamily: "Inter_400Regular", letterSpacing: 0.3, opacity: 0.75 },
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

  // Text stack — premium glass memory card
  textStack: {
    marginHorizontal: 16,
    marginVertical: 8,
    backgroundColor: "rgba(232,72,85,0.04)",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(232,72,85,0.22)",
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 24,
    shadowColor: "#E84855",
    shadowOpacity: 0.12,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  textQuoteMark: {
    fontSize: 68,
    color: "#E84855",
    opacity: 0.35,
    fontFamily: "Inter_700Bold",
    lineHeight: 68,
    marginBottom: -18,
    marginLeft: -4,
  },
  textStackInner: { gap: 14 },
  textSeparator: { height: 1, marginVertical: 4 },
  textContent: {
    fontSize: 19,
    fontFamily: "Inter_400Regular",
    lineHeight: 31,
    letterSpacing: 0.2,
    color: "rgba(255,255,255,0.92)",
  },
  textFrom: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    marginTop: 10,
    color: "rgba(255,255,255,0.35)",
  },

  // Image carousel — glass memory card
  carouselWrap: {
    marginHorizontal: 16,
    marginVertical: 8,
    borderRadius: 22,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255,159,28,0.25)",
    backgroundColor: "rgba(255,159,28,0.04)",
    shadowColor: "#FF9F1C",
    shadowOpacity: 0.12,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  carouselImage: { height: 300 },
  carouselDots: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 5,
    paddingVertical: 10,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  carouselDot: { height: 6, borderRadius: 3, backgroundColor: "#FF9F1C" },

  // Audio player
  audioCard: {
    marginHorizontal: 20,
    marginVertical: 8,
    backgroundColor: "rgba(232,72,85,0.06)",
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(232,72,85,0.18)",
    padding: 20,
    gap: 10,
  },
  waveformRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    height: 40,
  },
  waveBar: { flex: 1, borderRadius: 2, minWidth: 2 },
  audioLabel: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: "#E84855",
  },
  scrubberTrack: {
    height: 32,
    justifyContent: "center",
    position: "relative",
  },
  scrubberBg: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 3,
    borderRadius: 2,
    backgroundColor: "rgba(232,72,85,0.15)",
  },
  scrubberFill: {
    position: "absolute",
    left: 0,
    height: 3,
    borderRadius: 2,
    backgroundColor: "#E84855",
  },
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
  audioControls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 28,
    marginTop: 4,
  },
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

  // Video — glass memory card
  videoWrap: {
    marginHorizontal: 16,
    marginVertical: 8,
    height: 220,
    borderRadius: 22,
    overflow: "hidden",
    backgroundColor: "#000",
    borderWidth: 1,
    borderColor: "rgba(150,100,200,0.28)",
    shadowColor: "rgba(150,100,200,0.6)",
    shadowOpacity: 0.22,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  videoInner: { width: "100%", height: "100%" },

  // Completion screen
  completeContainer: { flex: 1, paddingHorizontal: 28 },
  completeContent: { flex: 1, justifyContent: "center", gap: 20 },
  completeHeart: { fontSize: 40, color: "#E84855", textAlign: "center" },
  completeTitle: {
    fontSize: 34,
    fontFamily: "Inter_700Bold",
    color: "#fff",
    textAlign: "center",
  },
  completeSub: {
    fontSize: 16,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.7)",
    textAlign: "center",
    lineHeight: 26,
  },
  summaryCards: { maxHeight: 200 },
  summaryCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  summaryNum: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  summaryNumText: { fontSize: 12, fontFamily: "Inter_700Bold", color: "#fff" },
  summaryWpTitle: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.9)",
  },
  summaryWpCount: { fontSize: 12, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.4)" },
  completeButtons: { gap: 10, marginTop: 8 },
  // Cinematic recap button
  recapButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    borderRadius: 18,
    paddingVertical: 18,
    backgroundColor: "#E84855",
    shadowColor: "#E84855",
    shadowOpacity: 0.50,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 5 },
    elevation: 7,
    position: "relative",
  },
  recapButtonText: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: "#fff",
    letterSpacing: -0.3,
  },
  recapBadge: {
    position: "absolute",
    top: -6,
    right: 14,
    backgroundColor: "rgba(255,255,255,0.25)",
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 0.5,
    borderColor: "rgba(255,255,255,0.4)",
  },
  recapBadgeText: {
    fontSize: 10,
    color: "#fff",
    fontFamily: "Inter_700Bold",
    letterSpacing: 0.5,
  },
  // Primary export button — "Share as Image"
  imageButton: {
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
    position: "relative",
  },
  imageButtonText: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: "#1A0508",
    letterSpacing: -0.3,
  },
  imageButtonBadge: {
    position: "absolute",
    top: -6,
    right: 14,
    backgroundColor: "#FF9F1C",
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  imageButtonBadgeText: {
    fontSize: 10,
    color: "#fff",
    fontFamily: "Inter_700Bold",
  },

  // Secondary export button — "Save as PDF"
  memoirButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 16,
    paddingVertical: 15,
    backgroundColor: "rgba(255,255,255,0.10)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.20)",
  },
  memoirButtonText: { fontSize: 16, fontFamily: "Inter_500Medium", color: "#E84855" },

  doneButton: {
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },
  doneText: { fontSize: 15, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.45)" },

  // Capture loading modal
  captureOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#0D0D0D",
    alignItems: "center",
    justifyContent: "center",
  },
  capturePill: {
    backgroundColor: "#1A1A1A",
    borderRadius: 24,
    paddingHorizontal: 40,
    paddingVertical: 36,
    alignItems: "center",
    gap: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.07)",
  },
  captureTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 17,
    color: "#fff",
    textAlign: "center",
  },
  captureSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: "rgba(255,255,255,0.38)",
    textAlign: "center",
  },
});
