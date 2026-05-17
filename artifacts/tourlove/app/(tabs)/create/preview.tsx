import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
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
import { useSoundtrack } from "@/context/SoundtrackContext";
import { SoundtrackPill } from "@/components/SoundtrackPill";
import { useColors } from "@/hooks/useColors";
import { getMediaServingUrl } from "@/utils/uploadMedia";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

// ─── Types ────────────────────────────────────────────────────────────────────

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

// ─── Story block helpers ───────────────────────────────────────────────────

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
          <View
            key={i}
            style={[styles.waveBar, {
              height: h,
              backgroundColor: i / WAVE_HEIGHTS.length < progress ? "#E84855" : "rgba(232,72,85,0.18)",
            }]}
          />
        ))}
      </View>
      <Text style={styles.audioLabel}>Voice memory</Text>
      <TouchableOpacity
        onPress={(e) => handleSeek(e.nativeEvent.locationX)}
        style={styles.scrubberTrack}
        onLayout={(e) => { barWidth.current = e.nativeEvent.layout.width; }}
        activeOpacity={1}
      >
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
          <View style={styles.skipWrap}>
            <Feather name="rotate-ccw" size={15} color="rgba(232,72,85,0.65)" />
            <Text style={styles.skipLabel}>15</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity style={styles.playPauseBtn} onPress={togglePlay} disabled={isLoading}>
          {isLoading ? <ActivityIndicator color="#fff" size="small" /> : <Feather name={isPlaying ? "pause" : "play"} size={20} color="#fff" />}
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
        onPlaybackStatusUpdate={(s) => {
          if (s.isLoaded) setIsVidPlaying(s.isPlaying ?? false);
        }}
      />
    </View>
  );
}

// ─── Image carousel ───────────────────────────────────────────────────────────
function ImageCarousel({ blocks, urls }: { blocks: LocalBlock[]; urls: string[] }) {
  const [activeIdx, setActiveIdx] = useState(0);

  if (blocks.length === 1) {
    return (
      <Image
        source={{ uri: urls[0] }}
        style={[styles.carouselImage, { width: SCREEN_WIDTH }]}
        resizeMode="cover"
      />
    );
  }

  return (
    <View>
      <FlatList
        data={urls}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(_, i) => String(i)}
        renderItem={({ item }) => (
          <Image source={{ uri: item }} style={[styles.carouselImage, { width: SCREEN_WIDTH }]} resizeMode="cover" />
        )}
        onMomentumScrollEnd={(e) => {
          setActiveIdx(Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH));
        }}
      />
      <View style={styles.carouselDots}>
        {urls.map((_, i) => (
          <View
            key={i}
            style={[styles.carouselDot, { opacity: i === activeIdx ? 1 : 0.3, width: i === activeIdx ? 18 : 6 }]}
          />
        ))}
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
  const { tourId, tourCode } = useLocalSearchParams<{ tourId: string; tourCode: string }>();
  const id = parseInt(tourId ?? "0", 10);

  const { data: tour, isLoading, isError } = useGetTour(id);
  const publishMutation = usePublishTour();
  const { setSoundtrackUrl } = useSoundtrack();

  const sortedWaypoints = useMemo(
    () => [...(tour?.waypoints ?? [])].sort((a, b) => a.orderIndex - b.orderIndex),
    [tour?.waypoints],
  );

  const [waypointIndex, setWaypointIndex] = useState(0);
  const [isComplete, setIsComplete] = useState(false);

  const revealAnim = useRef(new Animated.Value(0)).current;
  const revealTranslateY = revealAnim.interpolate({ inputRange: [0, 1], outputRange: [32, 0] });

  const paddingTop = Platform.OS === "web" ? 67 : insets.top;
  const paddingBottom = Platform.OS === "web" ? 34 : insets.bottom + 16;

  // Soundtrack
  useEffect(() => {
    const raw = tour?.soundtrackUrl;
    if (raw) {
      const playUrl = raw.startsWith("http://") || raw.startsWith("https://")
        ? raw
        : getMediaServingUrl(raw);
      setSoundtrackUrl(playUrl);
    } else {
      setSoundtrackUrl(null);
    }
    return () => { setSoundtrackUrl(null); };
  }, [tour?.soundtrackUrl]);

  // Reveal animation fires on mount + every stop change
  useEffect(() => {
    revealAnim.setValue(0);
    Animated.spring(revealAnim, { toValue: 1, useNativeDriver: true, tension: 70, friction: 12 }).start();
  }, [waypointIndex]);

  function handleNext() {
    if (waypointIndex >= sortedWaypoints.length - 1) {
      setIsComplete(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      setWaypointIndex((i) => i + 1);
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
            pathname: "/(tabs)/create/share",
            params: { tourCode, tourId: String(id) },
          });
        },
        onError: () => {
          Alert.alert("Error", "Could not approve this memory. Please try again.");
        },
      },
    );
  }

  // ── Loading / error ─────────────────────────────────────────────────────────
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

  // ── Completion screen ────────────────────────────────────────────────────────
  if (isComplete || !currentWaypoint) {
    return (
      <LinearGradient
        colors={["#0D0408", "#1A0810", "#2D1020"]}
        style={[styles.completeContainer, { paddingTop: paddingTop + 16, paddingBottom }]}
      >
        {/* Floating soundtrack pill */}
        <SoundtrackPill style={styles.completeTrackPill} />

        <View style={styles.completeContent}>
          {/* Cinematic star mark */}
          <Text style={styles.completeStar}>✦</Text>
          <Text style={styles.completeTitle}>Preview Complete</Text>
          <Text style={styles.completeSub}>
            You've experienced exactly what{"\n"}
            <Text style={styles.completeSubBold}>{tour.creatorName}</Text>'s recipient will feel.
          </Text>

          {/* Stop summary */}
          <ScrollView
            style={styles.summaryScroll}
            contentContainerStyle={styles.summaryScrollContent}
            showsVerticalScrollIndicator={false}
          >
            {sortedWaypoints.map((wp, i) => {
              const blocks = getEffectiveStoryBlocks(wp);
              return (
                <View key={wp.id} style={styles.summaryCard}>
                  <View
                    style={[
                      styles.summaryNum,
                      {
                        backgroundColor:
                          i === 0 ? "#34C759"
                          : i === sortedWaypoints.length - 1 ? "#E84855"
                          : "#FF9F1C",
                      },
                    ]}
                  >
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

        {/* CTAs */}
        <View style={styles.completeCTAs}>
          {/* Approve & Share — primary */}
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
                <Text style={styles.approveBtnText}>Approve & Share</Text>
              </>
            )}
          </TouchableOpacity>

          {/* Continue Editing — ghost */}
          <TouchableOpacity style={styles.editBtn} onPress={handleEdit} activeOpacity={0.75}>
            <Feather name="edit-2" size={16} color="rgba(255,255,255,0.65)" />
            <Text style={styles.editBtnText}>Continue Editing</Text>
          </TouchableOpacity>
        </View>
      </LinearGradient>
    );
  }

  // ── Story block rendering ────────────────────────────────────────────────────
  const storyBlocks = getEffectiveStoryBlocks(currentWaypoint);
  const isLastWaypoint = waypointIndex === sortedWaypoints.length - 1;
  const groups = groupBlocks(storyBlocks);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Floating soundtrack pill */}
      <SoundtrackPill style={{ position: "absolute", right: 16, zIndex: 100, top: paddingTop + 52 }} />

      {/* ── Preview mode banner ── */}
      <View style={[styles.previewBanner, { top: paddingTop + 6 }]}>
        <Feather name="eye" size={10} color="#92400E" />
        <Text style={styles.previewBannerText}>PREVIEW MODE</Text>
      </View>

      {/* ── Header ── */}
      <View style={[styles.header, { paddingTop: paddingTop + 10, borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={handleEdit} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
          <Feather name="x" size={20} color={colors.mutedForeground} />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Text style={[styles.headerTitle, { color: colors.foreground }]} numberOfLines={1}>
            {tour.title}
          </Text>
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
                      : colors.border,
                    flex: i === waypointIndex ? 2 : 1,
                  },
                ]}
              />
            ))}
          </View>
        </View>

        {/* Spacer to balance close button */}
        <View style={{ width: 20 }} />
      </View>

      {/* ── Stop header ── */}
      <View style={[styles.revealHeader, { borderBottomColor: colors.border }]}>
        <Text style={[styles.revealMemoryNum, { color: colors.primary }]}>
          Memory {waypointIndex + 1} of {sortedWaypoints.length}
        </Text>
        <Text style={[styles.revealTitle, { color: colors.foreground }]}>
          {currentWaypoint.title}
        </Text>
      </View>

      {/* ── Animated story blocks ── */}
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
              return <TextStack key={gi} blocks={group.blocks} creatorName={tour.creatorName} />;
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

      {/* ── Footer ── */}
      <View style={[styles.revealFooter, { paddingBottom, borderTopColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.nextStopBtn, { backgroundColor: colors.primary, shadowColor: colors.primary }]}
          onPress={handleNext}
          activeOpacity={0.85}
        >
          <Text style={styles.nextStopText}>
            {isLastWaypoint ? "Preview Complete" : "Next Stop"}
          </Text>
          <Feather name={isLastWaypoint ? "check-circle" : "arrow-right"} size={19} color="#fff" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 },
  loadingText: { fontSize: 15, fontFamily: "Inter_400Regular" },
  backLink: { fontSize: 15, fontFamily: "Inter_600SemiBold", marginTop: 8 },

  // Preview banner
  previewBanner: {
    position: "absolute",
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#FEF3C7",
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 4,
    zIndex: 200,
  },
  previewBannerText: {
    fontSize: 10,
    fontFamily: "Inter_700Bold",
    letterSpacing: 1.5,
    color: "#92400E",
  },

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
    borderRadius: 18,
    padding: 18,
    gap: 12,
  },
  waveformRow: { flexDirection: "row", alignItems: "center", gap: 2, height: 36 },
  waveBar: { flex: 1, borderRadius: 2, minHeight: 3 },
  audioLabel: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    color: "#E84855",
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  scrubberTrack: { height: 24, justifyContent: "center", position: "relative" },
  scrubberBg: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: "rgba(232,72,85,0.15)",
    borderRadius: 2,
  },
  scrubberFill: {
    position: "absolute",
    left: 0,
    height: 3,
    backgroundColor: "#E84855",
    borderRadius: 2,
  },
  scrubberThumb: {
    position: "absolute",
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: "#E84855",
    marginLeft: -7,
    top: 5,
    shadowColor: "#E84855",
    shadowOpacity: 0.4,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  timeRow: { flexDirection: "row", justifyContent: "space-between" },
  timeText: { fontSize: 11, fontFamily: "Inter_500Medium", color: "#E84855", opacity: 0.7 },
  audioControls: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 24 },
  skipWrap: { flexDirection: "row", alignItems: "center", gap: 2 },
  skipLabel: { fontSize: 11, fontFamily: "Inter_600SemiBold", color: "rgba(232,72,85,0.65)" },
  playPauseBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#E84855",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#E84855",
    shadowOpacity: 0.4,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  audioError: { fontSize: 12, fontFamily: "Inter_400Regular", color: "#E84855", textAlign: "center" },

  // Video
  videoWrap: {
    marginHorizontal: 20,
    marginVertical: 8,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: "#000",
    height: 240,
  },
  videoInner: { flex: 1 },

  // Completion screen
  completeContainer: { flex: 1, paddingHorizontal: 24 },
  completeTrackPill: { position: "absolute", right: 20, top: 64, zIndex: 100 },
  completeContent: { flex: 1, alignItems: "center", gap: 12, paddingTop: 16 },
  completeStar: {
    fontSize: 48,
    color: "#E84855",
    fontFamily: "Inter_700Bold",
    opacity: 0.9,
    marginBottom: 4,
  },
  completeTitle: {
    fontSize: 30,
    fontFamily: "Inter_700Bold",
    color: "#fff",
    textAlign: "center",
    letterSpacing: -0.5,
  },
  completeSub: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.6)",
    textAlign: "center",
    lineHeight: 22,
  },
  completeSubBold: { fontFamily: "Inter_600SemiBold", color: "rgba(255,255,255,0.85)" },
  summaryScroll: { width: "100%", maxHeight: 220 },
  summaryScrollContent: { gap: 8, paddingVertical: 4 },
  summaryCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  summaryNum: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  summaryNumText: { fontSize: 13, fontFamily: "Inter_700Bold", color: "#fff" },
  summaryCardText: { flex: 1, gap: 2 },
  summaryWpTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#fff" },
  summaryWpBlocks: { fontSize: 12, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.5)" },
  completeCTAs: { gap: 10, paddingTop: 8 },
  approveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: "#F9CCC8",
    borderRadius: 18,
    paddingVertical: 18,
    shadowColor: "#E84855",
    shadowOpacity: 0.5,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  approveBtnText: { fontSize: 17, fontFamily: "Inter_700Bold", color: "#1A0508" },
  editBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 18,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },
  editBtnText: { fontSize: 15, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.65)" },
});
