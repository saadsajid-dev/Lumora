/**
 * LumoraGuide — the persistent ✦ contextual guide.
 *
 * A small coral icon floats in the corner of every tab screen.
 * Tapping it reveals a bottom sheet with screen-specific guidance
 * written in Lumora's emotional, poetic tone.
 *
 * After onboarding completes, the icon animates in from the same
 * visual language — creating continuity with the intro experience.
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

const { height: SH } = Dimensions.get("window");
const CORAL = "#E84855";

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
  navigate: {
    headline: "You're inside a memory",
    body: "Follow the compass to each stop. The story reveals itself only when you arrive.\n\nTake your time — every discovery was placed there for you.",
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

function getGuideEntry(pathname: string): GuideEntry {
  if (pathname === "/" || pathname === "" || pathname.match(/^\/(tabs)?\/?(index)?$/)) {
    return GUIDE.home;
  }
  const checks: Array<[string, string]> = [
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
  for (const [fragment, key] of checks) {
    if (pathname.includes(fragment)) return GUIDE[key];
  }
  return GUIDE.default;
}

// ─── Guide sheet ──────────────────────────────────────────────────────────────

function GuideSheet({
  entry,
  onClose,
}: {
  entry: GuideEntry;
  onClose: () => void;
}) {
  const insets   = useSafeAreaInsets();
  const slideY   = useRef(new Animated.Value(SH * 0.6)).current;
  const bgFade   = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(slideY, {
        toValue: 0,
        tension: 80,
        friction: 12,
        useNativeDriver: true,
      }),
      Animated.timing(bgFade, { toValue: 1, duration: 360, useNativeDriver: true }),
    ]).start();
  }, []);

  const close = useCallback(() => {
    Animated.parallel([
      Animated.timing(slideY, { toValue: SH * 0.6, duration: 300, useNativeDriver: true }),
      Animated.timing(bgFade, { toValue: 0, duration: 260, useNativeDriver: true }),
    ]).start(() => onClose());
  }, [onClose]);

  const pb = Platform.OS === "web" ? 36 : insets.bottom + 20;

  return (
    <Modal
      visible
      animationType="none"
      transparent
      statusBarTranslucent
      onRequestClose={close}
    >
      {/* Backdrop */}
      <Animated.View style={[styles.backdrop, { opacity: bgFade }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} />
      </Animated.View>

      {/* Sheet */}
      <Animated.View
        style={[styles.sheet, { transform: [{ translateY: slideY }], paddingBottom: pb }]}
      >
        <LinearGradient
          colors={["#0E0619", "#08031A", "#060212"]}
          style={StyleSheet.absoluteFill}
        />

        {/* Drag handle */}
        <View style={styles.handle} />

        {/* Header */}
        <View style={styles.sheetHeader}>
          <View style={styles.sheetBrand}>
            <Text style={styles.sheetSparkle}>✦</Text>
            <Text style={styles.sheetBrandText}>LUMORA GUIDE</Text>
          </View>
          <TouchableOpacity
            style={styles.sheetClose}
            onPress={close}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            activeOpacity={0.7}
          >
            <Feather name="x" size={17} color="rgba(255,255,255,0.45)" />
          </TouchableOpacity>
        </View>

        {/* Divider */}
        <View style={styles.sheetDivider} />

        {/* Body */}
        <View style={styles.sheetBody}>
          <Text style={styles.sheetHeadline}>{entry.headline}</Text>
          <Text style={styles.sheetBodyText}>{entry.body}</Text>
          {entry.note ? (
            <View style={styles.sheetNoteRow}>
              <Feather name="info" size={11} color="rgba(232,72,85,0.60)" />
              <Text style={styles.sheetNote}>{entry.note}</Text>
            </View>
          ) : null}
        </View>

        {/* Tap to close hint */}
        <Text style={styles.sheetDismissHint}>Tap outside to close</Text>
      </Animated.View>
    </Modal>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function LumoraGuide() {
  const insets    = useSafeAreaInsets();
  const pathname  = usePathname();
  const { isOnboardingSeen } = useGuide();

  const [sheetOpen, setSheetOpen] = useState(false);

  // Icon entry animation
  const iconScale   = useRef(new Animated.Value(0)).current;
  const iconOpacity = useRef(new Animated.Value(0)).current;
  const iconPulse   = useRef(new Animated.Value(1)).current;

  // Track whether onboarding was already seen at mount
  const wasSeenAtMount = useRef<boolean | null>(null);
  const entryAnimDone  = useRef(false);

  useEffect(() => {
    if (isOnboardingSeen === null) return; // still loading

    if (wasSeenAtMount.current === null) {
      wasSeenAtMount.current = isOnboardingSeen;
    }

    if (!entryAnimDone.current) {
      entryAnimDone.current = true;

      const freshDismiss = wasSeenAtMount.current === false && isOnboardingSeen === true;

      // Delay entry slightly after onboarding dismissal
      const delay = freshDismiss ? 320 : 0;

      setTimeout(() => {
        Animated.parallel([
          Animated.spring(iconScale, {
            toValue: 1,
            tension: freshDismiss ? 100 : 80,
            friction: 8,
            useNativeDriver: true,
          }),
          Animated.timing(iconOpacity, {
            toValue: 1,
            duration: 400,
            useNativeDriver: true,
          }),
        ]).start(() => {
          // Brief welcoming pulse after first appearance
          if (freshDismiss) {
            Animated.sequence([
              Animated.timing(iconPulse, { toValue: 1.28, duration: 380, useNativeDriver: true }),
              Animated.timing(iconPulse, { toValue: 1,    duration: 340, useNativeDriver: true }),
              Animated.timing(iconPulse, { toValue: 1.14, duration: 300, useNativeDriver: true }),
              Animated.timing(iconPulse, { toValue: 1,    duration: 280, useNativeDriver: true }),
            ]).start();
          }
        });
      }, delay);
    }
  }, [isOnboardingSeen]);

  const handleOpen = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSheetOpen(true);
  }, []);

  const handleClose = useCallback(() => {
    setSheetOpen(false);
  }, []);

  // Don't render until we know onboarding state
  if (isOnboardingSeen === null || isOnboardingSeen === false) return null;

  const pb  = Platform.OS === "web" ? 20 : insets.bottom + 16;
  const entry = getGuideEntry(pathname);

  return (
    <>
      {/* Floating ✦ icon */}
      <Animated.View
        style={[
          styles.iconWrap,
          {
            bottom:    pb,
            opacity:   iconOpacity,
            transform: [{ scale: Animated.multiply(iconScale, iconPulse) }],
          },
        ]}
        pointerEvents="box-none"
      >
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={handleOpen}
          activeOpacity={0.75}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Text style={styles.iconSparkle}>✦</Text>
        </TouchableOpacity>
      </Animated.View>

      {/* Guide sheet */}
      {sheetOpen && <GuideSheet entry={entry} onClose={handleClose} />}
    </>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  // ── Floating icon ──────────────────────────────────────────────────────────
  iconWrap: {
    position: "absolute",
    right: 18,
    zIndex: 200,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(232,72,85,0.10)",
    borderWidth: 0.8,
    borderColor: "rgba(232,72,85,0.32)",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: CORAL,
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  iconSparkle: {
    fontSize: 14,
    color: CORAL,
    opacity: 0.85,
  },

  // ── Backdrop ───────────────────────────────────────────────────────────────
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.54)",
  },

  // ── Sheet ──────────────────────────────────────────────────────────────────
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
    minHeight: SH * 0.38,
  },
  handle: {
    width: 38,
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
    fontSize: 13,
    color: CORAL,
    opacity: 0.8,
  },
  sheetBrandText: {
    fontSize: 9,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.30)",
    letterSpacing: 3.0,
  },
  sheetClose: {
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
    color: "rgba(255,255,255,0.62)",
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
    color: "rgba(232,72,85,0.55)",
    fontStyle: "italic",
  },
  sheetDismissHint: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.18)",
    textAlign: "center",
    marginTop: 18,
    letterSpacing: 0.3,
  },
});
