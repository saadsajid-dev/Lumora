/**
 * Cinematic Experience Recap — programmatically reconstructed from tour data.
 * NOT a screen recording. Renders animated scenes from real journey content:
 * intro → per-waypoint (image / text with Ken Burns) → branded outro.
 * Shares a captured frame of the current scene via the system share sheet.
 */
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { Audio } from "expo-av";
import * as Sharing from "expo-sharing";
import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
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

const { width: SW, height: SH } = Dimensions.get("window");
const CORAL = "#E84855";

// ─── Types ────────────────────────────────────────────────────────────────────

type LocalBlock = {
  id: string;
  type: "text" | "image" | "audio" | "video";
  text?: string;
  url?: string;
};

type RecapWP = {
  title: string;
  locationRef?: string;
  imageUrl?: string;
  textContent?: string;
};

type RecapScene =
  | { kind: "intro" }
  | { kind: "waypoint"; data: RecapWP; index: number; total: number }
  | { kind: "outro" };

// ─── Utilities ────────────────────────────────────────────────────────────────

function getBlocks(wp: Waypoint): LocalBlock[] {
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

function buildScenes(tour: Tour): RecapScene[] {
  const wps = [...(tour.waypoints ?? [])]
    .sort((a, b) => a.orderIndex - b.orderIndex)
    .slice(0, 4);

  const scenes: RecapScene[] = [{ kind: "intro" }];
  for (let i = 0; i < wps.length; i++) {
    const wp = wps[i];
    const blocks = getBlocks(wp);
    const img = blocks.find((b) => b.type === "image" && b.url);
    const txt = blocks.find((b) => b.type === "text" && b.text);
    scenes.push({
      kind: "waypoint",
      data: {
        title: wp.title,
        locationRef: wp.locationRef ?? undefined,
        imageUrl: img?.url ? getMediaServingUrl(img.url) : undefined,
        textContent: txt?.text,
      },
      index: i,
      total: wps.length,
    });
  }
  scenes.push({ kind: "outro" });
  return scenes;
}

function getSceneDurationMs(scene: RecapScene, wpCount: number): number {
  if (scene.kind === "intro") return 2800;
  if (scene.kind === "outro") return 0; // user-controlled, no auto-advance
  const availableMs = 15000 - 2800;
  return Math.max(2200, Math.min(5000, Math.floor(availableMs / Math.max(1, Math.min(wpCount, 4)))));
}

// ─── Intro scene ──────────────────────────────────────────────────────────────

function IntroScene({ tour }: { tour: Tour }) {
  const glowAnim = useRef(new Animated.Value(0.7)).current;
  const titleSlide = useRef(new Animated.Value(18)).current;
  const titleFade = useRef(new Animated.Value(0)).current;
  const wpCount = (tour.waypoints ?? []).length;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(titleFade, { toValue: 1, duration: 700, delay: 350, useNativeDriver: true }),
      Animated.timing(titleSlide, { toValue: 0, duration: 700, delay: 350, useNativeDriver: true }),
    ]).start();
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, { toValue: 1, duration: 1200, useNativeDriver: true }),
        Animated.timing(glowAnim, { toValue: 0.6, duration: 1200, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  return (
    <View style={StyleSheet.absoluteFill}>
      <LinearGradient
        colors={["#08020D", "#1C0A10", "#0A0510"]}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.introBg} />
      <Animated.View style={[styles.centerContent, { opacity: titleFade, transform: [{ translateY: titleSlide }] }]}>
        <Animated.Text style={[styles.introSparkle, { opacity: glowAnim }]}>✦</Animated.Text>
        <Text style={styles.introEyebrow}>MEMORY RECAP</Text>
        <Text style={styles.introTitle} numberOfLines={3}>{tour.title}</Text>
        <Text style={styles.introBy}>by {tour.creatorName}</Text>
        <View style={styles.introPill}>
          <Feather name="map-pin" size={11} color={CORAL} />
          <Text style={styles.introPillText}>
            {wpCount} {wpCount === 1 ? "stop" : "stops"}
          </Text>
        </View>
      </Animated.View>
    </View>
  );
}

// ─── Waypoint scene ───────────────────────────────────────────────────────────

function WaypointScene({ scene }: { scene: Extract<RecapScene, { kind: "waypoint" }> }) {
  const kbScale = useRef(new Animated.Value(1.0)).current;
  const kbTransX = useRef(new Animated.Value(0)).current;
  const textFade = useRef(new Animated.Value(0)).current;
  const textSlide = useRef(new Animated.Value(22)).current;

  useEffect(() => {
    Animated.timing(kbScale, { toValue: 1.12, duration: 6000, useNativeDriver: true }).start();
    Animated.timing(kbTransX, { toValue: scene.index % 2 === 0 ? -18 : 18, duration: 6000, useNativeDriver: true }).start();
    Animated.parallel([
      Animated.timing(textFade, { toValue: 1, duration: 600, delay: 450, useNativeDriver: true }),
      Animated.timing(textSlide, { toValue: 0, duration: 600, delay: 450, useNativeDriver: true }),
    ]).start();
  }, []);

  const { data } = scene;

  return (
    <View style={[StyleSheet.absoluteFill, styles.sceneOverflow]}>
      {data.imageUrl ? (
        <>
          <Animated.View
            style={[
              styles.kbContainer,
              { transform: [{ scale: kbScale }, { translateX: kbTransX }] },
            ]}
          >
            <Image
              source={{ uri: data.imageUrl }}
              style={styles.kbImage}
              resizeMode="cover"
            />
          </Animated.View>
          <LinearGradient
            colors={["rgba(0,0,0,0.60)", "rgba(0,0,0,0.10)", "rgba(0,0,0,0.85)"]}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
        </>
      ) : (
        <LinearGradient
          colors={["#0D0210", "#1A0810", "#0A0205"]}
          style={StyleSheet.absoluteFill}
        />
      )}

      {/* Stop chip */}
      <View style={styles.stopChip}>
        <Text style={styles.stopChipText}>STOP {scene.index + 1} / {scene.total}</Text>
      </View>

      {/* Center text */}
      <Animated.View
        style={[
          styles.wpTextContent,
          { opacity: textFade, transform: [{ translateY: textSlide }] },
        ]}
      >
        {data.locationRef ? (
          <Text style={styles.wpLocationRef} numberOfLines={1}>{data.locationRef}</Text>
        ) : null}
        <Text style={styles.wpTitle} numberOfLines={2}>{data.title}</Text>
        {data.textContent && !data.imageUrl ? (
          <Text style={styles.wpText} numberOfLines={4}>"{data.textContent}"</Text>
        ) : null}
      </Animated.View>
    </View>
  );
}

// ─── Outro scene ──────────────────────────────────────────────────────────────

function OutroScene({ tour }: { tour: Tour }) {
  const glowAnim = useRef(new Animated.Value(0.65)).current;
  const contentFade = useRef(new Animated.Value(0)).current;
  const contentSlide = useRef(new Animated.Value(24)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(contentFade, { toValue: 1, duration: 800, useNativeDriver: true }),
      Animated.timing(contentSlide, { toValue: 0, duration: 800, useNativeDriver: true }),
    ]).start();
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, { toValue: 1, duration: 1500, useNativeDriver: true }),
        Animated.timing(glowAnim, { toValue: 0.55, duration: 1500, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  return (
    <View style={StyleSheet.absoluteFill}>
      <LinearGradient
        colors={["#080210", "#1C0A10", "#2A0F18"]}
        style={StyleSheet.absoluteFill}
      />
      <Animated.View
        style={[
          styles.centerContent,
          { opacity: contentFade, transform: [{ translateY: contentSlide }] },
        ]}
      >
        <Animated.Text style={[styles.outroSparkle, { opacity: glowAnim }]}>✦</Animated.Text>
        <Text style={styles.outroCaptured}>Journey captured.</Text>
        <View style={styles.outroLogoRow}>
          <Feather name="map-pin" size={13} color={CORAL} />
          <Text style={styles.outroLumora}>MADE WITH LUMORA</Text>
        </View>
        <Text style={styles.outroTitle} numberOfLines={2}>{tour.title}</Text>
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
  const [sceneIndex, setSceneIndex] = useState(0);
  const [shareLoading, setShareLoading] = useState(false);
  const [shareSuccess, setShareSuccess] = useState(false);

  const containerRef = useRef<View>(null);
  const soundRef = useRef<Audio.Sound | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fadeAnim = useRef(new Animated.Value(0)).current;

  const scenes = buildScenes(tour);
  const wpCount = Math.min((tour.waypoints ?? []).length, 4);
  const currentScene = scenes[sceneIndex];
  const isOutro = currentScene?.kind === "outro";

  // ── Soundtrack ─────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!visible) return;
    const raw = tour.soundtrackUrl;
    if (!raw) return;

    const url = raw.startsWith("http://") || raw.startsWith("https://")
      ? raw
      : getMediaServingUrl(raw);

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
          { shouldPlay: true, volume: 0.7, isLooping: true }
        );
        if (!mounted) { await sound.unloadAsync().catch(() => {}); return; }
        soundRef.current = sound;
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

  useEffect(() => {
    if (!visible) return;

    const scene = scenes[sceneIndex];
    const dur = getSceneDurationMs(scene, wpCount);

    // Fade in
    fadeAnim.setValue(0);
    Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }).start();

    if (dur === 0) return; // Outro stays until user dismisses

    // Fade out just before end
    exitTimerRef.current = setTimeout(() => {
      Animated.timing(fadeAnim, { toValue: 0, duration: 380, useNativeDriver: true }).start();
    }, dur - 420);

    // Advance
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

  // ── Share ──────────────────────────────────────────────────────────────────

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
          dialogTitle: `Share memory recap — ${tour.title}`,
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

  // ── Replay from start ──────────────────────────────────────────────────────

  const handleReplay = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setShareSuccess(false);
    setSceneIndex(0);
  }, []);

  const pt = Platform.OS === "web" ? 56 : insets.top + 14;
  const pb = Platform.OS === "web" ? 40 : insets.bottom + 24;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <View ref={containerRef} style={styles.container} collapsable={false}>

        {/* Scene content — fades in/out between scenes */}
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: fadeAnim }]}>
          {currentScene?.kind === "intro" && <IntroScene tour={tour} />}
          {currentScene?.kind === "waypoint" && <WaypointScene scene={currentScene} />}
          {currentScene?.kind === "outro" && <OutroScene tour={tour} />}
        </Animated.View>

        {/* ── Top bar: scene indicator + close ── */}
        <View style={[styles.topBar, { paddingTop: pt }]} pointerEvents="box-none">
          <View style={styles.sceneDots} pointerEvents="none">
            {scenes.map((_, i) => (
              <View
                key={i}
                style={[
                  styles.dot,
                  i < sceneIndex && styles.dotDone,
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
            <Feather name="x" size={20} color="rgba(255,255,255,0.8)" />
          </TouchableOpacity>
        </View>

        {/* ── Outro action panel ── */}
        {isOutro && (
          <View style={[styles.bottomBar, { paddingBottom: pb }]}>
            {/* Share */}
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

            {/* Replay */}
            <TouchableOpacity style={styles.replayBtn} onPress={handleReplay} activeOpacity={0.8}>
              <Feather name="rotate-ccw" size={15} color="rgba(255,255,255,0.65)" />
              <Text style={styles.replayBtnText}>Watch again</Text>
            </TouchableOpacity>

            <Text style={styles.screenRecordHint}>
              Screen record to save as video
            </Text>
          </View>
        )}
      </View>
    </Modal>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
  },

  // Shared scene layout
  sceneOverflow: {
    overflow: "hidden",
  },
  centerContent: {
    position: "absolute",
    top: 0, left: 0, right: 0, bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 36,
    gap: 8,
  },

  // ── Intro ──
  introBg: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "transparent",
  },
  introSparkle: {
    fontSize: 44,
    color: CORAL,
    marginBottom: 4,
  },
  introEyebrow: {
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.45)",
    letterSpacing: 3.2,
    marginBottom: 6,
  },
  introTitle: {
    fontSize: 28,
    fontFamily: "Inter_700Bold",
    color: "#fff",
    textAlign: "center",
    letterSpacing: -0.3,
    lineHeight: 34,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 12,
  },
  introBy: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.60)",
    letterSpacing: 0.2,
  },
  introPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(232,72,85,0.14)",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderWidth: 0.5,
    borderColor: "rgba(232,72,85,0.40)",
    marginTop: 8,
  },
  introPillText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },

  // ── Waypoint ──
  kbContainer: {
    ...StyleSheet.absoluteFillObject,
  },
  kbImage: {
    width: SW,
    height: SH,
  },
  stopChip: {
    position: "absolute",
    top: 90,
    left: 20,
    backgroundColor: "rgba(0,0,0,0.52)",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 0.5,
    borderColor: "rgba(255,255,255,0.18)",
  },
  stopChipText: {
    fontSize: 9,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.7)",
    letterSpacing: 1.8,
  },
  wpTextContent: {
    position: "absolute",
    bottom: 160,
    left: 24,
    right: 24,
    alignItems: "center",
    gap: 6,
  },
  wpLocationRef: {
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.60)",
    letterSpacing: 2.8,
    textAlign: "center",
  },
  wpTitle: {
    fontSize: 27,
    fontFamily: "Inter_700Bold",
    color: "#fff",
    textAlign: "center",
    letterSpacing: -0.2,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 12,
  },
  wpText: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.75)",
    textAlign: "center",
    lineHeight: 22,
    fontStyle: "italic",
    marginTop: 4,
  },

  // ── Outro ──
  outroSparkle: {
    fontSize: 52,
    color: CORAL,
    marginBottom: 6,
  },
  outroCaptured: {
    fontSize: 18,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.70)",
    letterSpacing: 0.3,
  },
  outroLogoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 4,
  },
  outroLumora: {
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.40)",
    letterSpacing: 3.0,
  },
  outroTitle: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
    color: "rgba(255,255,255,0.80)",
    textAlign: "center",
    letterSpacing: -0.2,
    marginTop: 14,
    lineHeight: 28,
  },

  // ── Top bar ──
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    gap: 10,
    zIndex: 10,
  },
  sceneDots: {
    flex: 1,
    flexDirection: "row",
    gap: 4,
    alignItems: "center",
  },
  dot: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.28)",
  },
  dotDone: {
    backgroundColor: "rgba(255,255,255,0.80)",
  },
  dotActive: {
    backgroundColor: CORAL,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },

  // ── Bottom bar ──
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 24,
    alignItems: "center",
    gap: 10,
    zIndex: 10,
  },
  shareBtn: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    backgroundColor: CORAL,
    borderRadius: 30,
    paddingVertical: 15,
    shadowColor: CORAL,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 6,
  },
  shareBtnSuccess: {
    backgroundColor: "#26A69A",
  },
  shareBtnText: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },
  replayBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  replayBtnText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.65)",
  },
  screenRecordHint: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.28)",
    letterSpacing: 0.2,
    marginBottom: 4,
  },
});
