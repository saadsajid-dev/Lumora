/**
 * LumoraGuide — the persistent ✦ contextual guide.
 *
 * A small coral icon lives in the corner of every tab screen.
 * Its position adapts to each screen's layout hierarchy so it never
 * covers important actions. On the navigate screen it hides entirely —
 * immersion is absolute there.
 *
 * On first visit to the home screen, a discovery pulse gently reveals
 * that this guide exists — then it rests, calm and subtle, forever after.
 *
 * Tapping it opens a dark bottom sheet with emotionally written,
 * screen-specific guidance.
 */
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Dimensions,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePathname } from "expo-router";
import { useGuide } from "@/context/GuideContext";
import { useColors } from "@/hooks/useColors";

const { height: SH } = Dimensions.get("window");
const CORAL = "#E84855";

// ─── Position config per screen ───────────────────────────────────────────────

type GuidePosition = "bottom-right" | "top-right" | "hidden";

const GUIDE_POSITIONS: Record<string, GuidePosition> = {
  home:         "bottom-right",
  create:       "top-right",
  waypoints:    "top-right",
  "edit-entry": "top-right",
  choose:       "top-right",
  preview:      "bottom-right",
  share:        "bottom-right",
  receive:      "bottom-right",
  navigate:     "hidden",
  reopen:       "bottom-right",
  default:      "bottom-right",
};

// ─── Guide content per screen ─────────────────────────────────────────────────

type GuideEntry = { headline: string; body: string; note?: string };

const GUIDE: Record<string, GuideEntry> = {
  home: {
    headline: "Your space",
    body: "Create a journey through real places — pin stops, leave memories, add a soundtrack.\n\nOr enter a code someone shared with you and follow their story through the world.",
  },
  create: {
    headline: "A new journey",
    body: "Begin with a title and your name. This is the identity your journey will carry — the first thing someone reads when they step into your memory.",
  },
  waypoints: {
    headline: "Pinning moments",
    body: "Tap the map to place a stop. Each pin holds a memory — a photo, words, a voice note — that someone will discover only when they physically arrive.",
    note: "Drag pins to reposition them.",
  },
  "edit-entry": {
    headline: "Leaving something behind",
    body: "Build the memory for this stop. Layer photos, text, and voice the way you remember it.\n\nThis is exactly what they'll feel when they arrive.",
  },
  choose: {
    headline: "Choosing a memory",
    body: "Select what to attach to this stop — a photo, video, or piece of audio. What you choose becomes part of what they'll discover.",
  },
  preview: {
    headline: "Preview your journey",
    body: "Walk through the experience before sharing. See it as someone else will — stop by stop, memory by memory.",
  },
  share: {
    headline: "Ready to release",
    body: "Six letters carry everything.\n\nYour journey is waiting for someone to enter this code and follow your footsteps through the world.",
  },
  receive: {
    headline: "Entering a journey",
    body: "Someone left a memory for you.\n\nEnter their code and let the world become your guide. You'll navigate to each stop and discover what they left behind.",
  },
  reopen: {
    headline: "A memory revisited",
    body: "Some journeys are worth walking again. Every stop is still there, waiting exactly where it was left.",
  },
  default: {
    headline: "Lumora",
    body: "Leave journeys through real places.\nDiscover memories step by step.\n\nEvery stop holds a story.",
  },
};

function getGuideKey(pathname: string): string {
  if (pathname === "/" || pathname === "" || /^\/(tabs\/?)?$/.test(pathname)) return "home";
  const pairs: Array<[string, string]> = [
    ["waypoints",   "waypoints"],
    ["edit-entry",  "edit-entry"],
    ["choose",      "choose"],
    ["share",       "share"],
    ["preview",     "preview"],
    ["navigate",    "navigate"],
    ["reopen",      "reopen"],
    ["receive",     "receive"],
    ["create",      "create"],
  ];
  for (const [fragment, key] of pairs) {
    if (pathname.includes(fragment)) return key;
  }
  return "default";
}

// ─── Guide sheet ──────────────────────────────────────────────────────────────

function GuideSheet({
  entry,
  onClose,
}: {
  entry: GuideEntry;
  onClose: () => void;
}) {
  const insets  = useSafeAreaInsets();
  const slideY  = useRef(new Animated.Value(SH * 0.55)).current;
  const bgFade  = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(slideY, {
        toValue: 0,
        tension: 80,
        friction: 12,
        useNativeDriver: true,
      }),
      Animated.timing(bgFade, { toValue: 1, duration: 340, useNativeDriver: true }),
    ]).start();
  }, []);

  const close = useCallback(() => {
    Animated.parallel([
      Animated.timing(slideY, { toValue: SH * 0.55, duration: 280, useNativeDriver: true }),
      Animated.timing(bgFade, { toValue: 0,          duration: 240, useNativeDriver: true }),
    ]).start(onClose);
  }, [onClose]);

  const pb = Platform.OS === "web" ? 36 : insets.bottom + 22;

  return (
    <Modal
      visible
      animationType="none"
      transparent
      statusBarTranslucent
      onRequestClose={close}
    >
      <Animated.View style={[styles.backdrop, { opacity: bgFade }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} />
      </Animated.View>

      <Animated.View
        style={[
          styles.sheet,
          { transform: [{ translateY: slideY }], paddingBottom: pb },
        ]}
      >
        <LinearGradient
          colors={["#0E0619", "#08031A", "#060212"]}
          style={StyleSheet.absoluteFill}
        />

        <View style={styles.handle} />

        <View style={styles.sheetHeader}>
          <View style={styles.sheetBrand}>
            <Text style={styles.sheetSparkle}>✦</Text>
            <Text style={styles.sheetBrandLabel}>LUMORA GUIDE</Text>
          </View>
          <TouchableOpacity
            style={styles.sheetCloseBtn}
            onPress={close}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            activeOpacity={0.7}
          >
            <Feather name="x" size={16} color="rgba(255,255,255,0.42)" />
          </TouchableOpacity>
        </View>

        <View style={styles.sheetDivider} />

        <View style={styles.sheetBody}>
          <Text style={styles.sheetHeadline}>{entry.headline}</Text>
          <Text style={styles.sheetBodyText}>{entry.body}</Text>
          {entry.note ? (
            <View style={styles.sheetNoteRow}>
              <Feather name="info" size={10} color="rgba(232,72,85,0.55)" />
              <Text style={styles.sheetNote}>{entry.note}</Text>
            </View>
          ) : null}
        </View>

        <Text style={styles.sheetDismissHint}>Tap anywhere outside to close</Text>
      </Animated.View>
    </Modal>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function LumoraGuide() {
  const insets   = useSafeAreaInsets();
  const pathname = usePathname();
  const { isGuideDiscovered, markGuideDiscovered } = useGuide();

  const [sheetOpen, setSheetOpen] = useState(false);

  const guideKey = getGuideKey(pathname);
  const position = GUIDE_POSITIONS[guideKey] ?? "bottom-right";
  const entry    = GUIDE[guideKey] ?? GUIDE.default;

  // ── Icon animation values ────────────────────────────────────────────────

  const iconScale   = useRef(new Animated.Value(0)).current;
  const iconOpacity = useRef(new Animated.Value(0)).current;
  const iconPulse   = useRef(new Animated.Value(1)).current;
  const glowOpacity = useRef(new Animated.Value(0)).current;

  // ── Entry on mount ───────────────────────────────────────────────────────

  useEffect(() => {
    Animated.parallel([
      Animated.spring(iconScale,   { toValue: 1, tension: 80, friction: 8, useNativeDriver: true }),
      Animated.timing(iconOpacity, { toValue: 1, duration: 400, useNativeDriver: true }),
    ]).start();
  }, []);

  // ── Discovery pulse (home screen, first time only) ───────────────────────

  useEffect(() => {
    if (guideKey !== "home") return;
    if (isGuideDiscovered === null || isGuideDiscovered === true) return;

    const t = setTimeout(() => {
      // Glow fade in
      Animated.timing(glowOpacity, { toValue: 1, duration: 350, useNativeDriver: true }).start();

      // Scale pulse sequence
      Animated.sequence([
        Animated.timing(iconPulse, { toValue: 1.35, duration: 420, useNativeDriver: true }),
        Animated.timing(iconPulse, { toValue: 1,    duration: 380, useNativeDriver: true }),
        Animated.delay(180),
        Animated.timing(iconPulse, { toValue: 1.22, duration: 340, useNativeDriver: true }),
        Animated.timing(iconPulse, { toValue: 1,    duration: 300, useNativeDriver: true }),
        Animated.delay(160),
        Animated.timing(iconPulse, { toValue: 1.12, duration: 280, useNativeDriver: true }),
        Animated.timing(iconPulse, { toValue: 1,    duration: 260, useNativeDriver: true }),
      ]).start(() => {
        // Glow fade out
        Animated.timing(glowOpacity, { toValue: 0, duration: 500, useNativeDriver: true }).start();
        markGuideDiscovered();
      });
    }, 1200);

    return () => clearTimeout(t);
  }, [guideKey, isGuideDiscovered]);

  // ── Callbacks — must be declared before any early return ────────────────

  const handleOpen = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSheetOpen(true);
  }, []);

  const handleClose = useCallback(() => setSheetOpen(false), []);

  // ── Hide on navigate (immersive screen) ─────────────────────────────────

  if (position === "hidden") return null;

  // ── Position style ───────────────────────────────────────────────────────

  const posStyle =
    position === "top-right"
      ? { top: (Platform.OS === "web" ? 16 : insets.top + 10), right: 18 }
      : { bottom: (Platform.OS === "web" ? 20 : insets.bottom + 18), right: 18 };

  return (
    <>
      {/* ✦ icon */}
      <Animated.View
        style={[
          styles.iconWrap,
          posStyle,
          {
            opacity:   iconOpacity,
            transform: [{ scale: Animated.multiply(iconScale, iconPulse) }],
          },
        ]}
        pointerEvents="box-none"
      >
        {/* Discovery glow halo */}
        <Animated.View
          style={[styles.glowHalo, { opacity: glowOpacity }]}
          pointerEvents="none"
        />
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={handleOpen}
          activeOpacity={0.75}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={styles.iconSparkle}>✦</Text>
        </TouchableOpacity>
      </Animated.View>

      {/* Guide sheet */}
      {sheetOpen && <GuideSheet entry={entry} onClose={handleClose} />}
    </>
  );
}

// ─── Inline guide button — nests inside custom screen headers ─────────────────
//
// Use this on immersive screens where the global floating overlay would conflict
// with existing header controls. Accepts an optional `tint` to adapt to dark
// (camera) or light (map) header contexts.

export function InlineGuideButton({
  screenKey,
  tint,
}: {
  screenKey: string;
  tint?: string;
}) {
  const colors = useColors();
  const [open, setOpen] = useState(false);
  const entry = GUIDE[screenKey] ?? GUIDE.default;
  const iconColor = tint ?? colors.mutedForeground;

  const handleOpen = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setOpen(true);
  }, []);

  const handleClose = useCallback(() => setOpen(false), []);

  return (
    <>
      <TouchableOpacity
        onPress={handleOpen}
        hitSlop={{ top: 12, bottom: 12, left: 14, right: 14 }}
        activeOpacity={0.7}
      >
        <Text style={[styles.inlineSparkle, { color: iconColor }]}>✦</Text>
      </TouchableOpacity>
      {open && <GuideSheet entry={entry} onClose={handleClose} />}
    </>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  iconWrap: {
    position: "absolute",
    zIndex: 200,
    alignItems: "center",
    justifyContent: "center",
  },
  glowHalo: {
    position: "absolute",
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: "rgba(232,72,85,0.18)",
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(232,72,85,0.10)",
    borderWidth: 0.8,
    borderColor: "rgba(232,72,85,0.30)",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: CORAL,
    shadowOpacity: 0.20,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  iconSparkle: {
    fontSize: 14,
    color: CORAL,
    opacity: 0.85,
  },

  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.52)",
  },
  sheet: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    overflow: "hidden",
    paddingTop: 12,
    paddingHorizontal: 22,
    minHeight: SH * 0.36,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignSelf: "center",
    marginBottom: 16,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sheetBrand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  sheetSparkle: {
    fontSize: 12,
    color: CORAL,
    opacity: 0.8,
  },
  sheetBrandLabel: {
    fontSize: 9,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.28)",
    letterSpacing: 3.0,
  },
  sheetCloseBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.07)",
    alignItems: "center",
    justifyContent: "center",
  },
  sheetDivider: {
    height: 0.5,
    backgroundColor: "rgba(255,255,255,0.08)",
    marginBottom: 20,
  },
  sheetBody: {
    gap: 12,
    flex: 1,
  },
  sheetHeadline: {
    fontSize: 23,
    fontFamily: "Inter_700Bold",
    color: "#fff",
    letterSpacing: -0.3,
    lineHeight: 28,
  },
  sheetBodyText: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.60)",
    lineHeight: 24,
    letterSpacing: 0.1,
  },
  sheetNoteRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 4,
  },
  sheetNote: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: "rgba(232,72,85,0.52)",
    fontStyle: "italic",
  },
  sheetDismissHint: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.16)",
    textAlign: "center",
    marginTop: 18,
    letterSpacing: 0.3,
  },

  // Inline variant — bare ✦ that lives inside a screen's own header row
  inlineSparkle: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    opacity: 0.75,
  },
});
