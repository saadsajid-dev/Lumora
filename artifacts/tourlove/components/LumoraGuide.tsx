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
  home:                "bottom-right",
  create:              "top-right",
  // Map screen is now full-screen cinematic — guide button overlaps the search bar
  waypoints:           "hidden",
  // Stop studio and soundtrack are focused creative screens — no guide distraction
  "moment-composer":   "hidden",
  soundtrack:          "hidden",
  "edit-entry":        "top-right",
  choose:              "top-right",
  preview:             "hidden",
  "preview-camera":    "hidden",
  waiting:             "hidden",
  "waiting-exhausted": "hidden",
  archive:             "bottom-right",
  share:               "bottom-right",
  receive:             "bottom-right",
  invitation:          "bottom-right",
  navigate:            "hidden",
  reopen:              "bottom-right",
  default:             "bottom-right",
};

// ─── Guide content per screen ─────────────────────────────────────────────────

type GuideEntry = { headline: string; body: string; note?: string };

const GUIDE: Record<string, GuideEntry> = {
  home: {
    headline: "Your space",
    body: "Everything you've made lives here — and everything made for you.\n\nTap 'Create memory' to begin a new journey for someone. Tap 'Discover' to enter a code and follow a journey that's been made for you.",
    note: "Tap any memory card in My Memories to continue building it.",
  },
  create: {
    headline: "Name your adventure",
    body: "The tour title is the first thing your receiver reads — before they take a single step. Let it feel meaningful without giving too much away.\n\nYour name goes alongside it, so they know who made this for them.\n\nTap 'Continue' when you're ready to start placing stops on the map.",
  },
  waypoints: {
    headline: "Where memory lives",
    body: "Tap anywhere on the map to drop a stop. Each pin marks a real place where someone will physically arrive to unlock what you left there.\n\nTap an existing pin to open and edit the memory attached to it.",
    note: "You need at least one stop to continue.",
  },
  "edit-entry": {
    headline: "Building the moment",
    body: "Layer what this place holds — text, photos, voice, or video. Each piece reveals in sequence when someone arrives here.\n\nThink about order. The first thing they see sets the emotional tone for the whole stop.",
    note: "Text and images often work best together.",
  },
  preview: {
    headline: "See it as they will",
    body: "You're walking through the journey as a receiver would — stop by stop, memory by memory.\n\n'I'm Here' is always unlocked in preview so you can move freely. If the pacing or content doesn't feel right, go back and adjust before sharing.",
    note: "Switch to Camera mode to preview the AR compass experience.",
  },
  "preview-camera": {
    headline: "The camera experience",
    body: "This is what receivers see in Camera mode — the directional compass overlaid on the real world.\n\nPoint the camera toward the next stop and follow the arrow. The memory unlocks the same way: arrive, tap 'I'm Here', and it opens.\n\nSwitch back to Map for the full overhead view.",
    note: "AR compass works best outdoors with open sky.",
  },
  waiting: {
    headline: "Waiting to be discovered",
    body: "This journey is out in the world, ready for someone to arrive.\n\nShare the code to let them begin — the six letters unlock everything you left at each stop.\n\nYou can preview the journey at any time before it's discovered. One final edit is still available if you need to change something.",
    note: "The code never expires. They can begin whenever they're ready.",
  },
  "waiting-exhausted": {
    headline: "This memory is fixed",
    body: "This journey is out in the world, and your final revision has been used.\n\nYou can still preview it anytime and share the code whenever you're ready.\n\nThe memory is now exactly as it will be discovered.",
    note: "Share the code whenever the moment feels right.",
  },
  archive: {
    headline: "Preserved",
    body: "This memory has moved beyond creation — someone walked the path, and the story unfolded exactly as you left it.\n\nYou can replay the full journey as your receiver experienced it, or export it as a memoir: a permanent, tangible record of what you made.",
    note: "Memoir export includes a map of every stop and the story you placed there.",
  },
  share: {
    headline: "Your journey is live",
    body: "Six letters carry everything — every stop, every memory, the music.\n\nShare the code however feels right. When someone enters it, the journey begins exactly as you left it.",
    note: "Codes never expire.",
  },
  receive: {
    headline: "Discover a memory",
    body: "Enter the six letters someone shared with you. The journey will appear — who made it, where it begins, and how many stops it holds.\n\nStep in when the moment feels right.",
    note: "Codes are not case-sensitive.",
  },
  invitation: {
    headline: "Your journey awaits",
    body: "This was made for you. Take a moment to see where it begins and who left it.\n\nWhen you're ready, the compass will guide you to the first stop. The memory opens only when you arrive.",
    note: "Make sure location access is on before you set out.",
  },
  navigate: {
    headline: "Finding your way",
    body: "Follow the compass arrow and move toward each stop. As you get close, the 'I'm Here' button activates and the memory begins to open.\n\nFor a more immersive experience, switch to Camera mode — the compass overlays onto the world around you.",
    note: "Memories unlock within 50 metres of each stop.",
  },
  "navigate-camera": {
    headline: "Through the world",
    body: "The world itself becomes part of the memory.\n\nPoint the camera and follow the overlay arrow to navigate. Arrive within range and 'I'm Here' activates — then what was left here opens around you.\n\nTap Map in the header if you need the overhead view.",
    note: "GPS accuracy can vary in dense urban areas.",
  },
  reopen: {
    headline: "Walking it again",
    body: "You've opened a journey you've already completed.\n\nAll the stops are still exactly where they were left. Some things are worth experiencing more than once.",
  },
  default: {
    headline: "Lumora",
    body: "Leave journeys through real places.\nDiscover memories step by step.\n\nEvery stop holds a story that only opens when you arrive.",
  },
};

function getGuideKey(pathname: string): string {
  if (pathname === "/" || pathname === "" || /^\/(tabs\/?)?$/.test(pathname)) return "home";
  const pairs: Array<[string, string]> = [
    // These must precede "create" — their paths also contain the "create" fragment
    ["moment-composer", "moment-composer"],
    ["soundtrack",      "soundtrack"],
    ["waypoints",       "waypoints"],
    ["edit-entry",      "edit-entry"],
    ["choose",          "choose"],
    ["archive",         "archive"],     // must precede "create"
    ["waiting",         "waiting"],
    ["share",           "share"],
    ["preview",         "preview"],
    ["navigate",        "navigate"],
    ["reopen",          "reopen"],
    ["invitation",      "invitation"],  // must precede "receive"
    ["receive",         "receive"],
    ["create",          "create"],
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
// Use on immersive screens where the global floating overlay would conflict with
// existing header controls. Always renders in Lumora's coral identity so it
// remains instantly recognisable regardless of the screen's background.

export function InlineGuideButton({ screenKey }: { screenKey: string }) {
  const [open, setOpen] = useState(false);
  const entry = GUIDE[screenKey] ?? GUIDE.default;

  const handleOpen = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setOpen(true);
  }, []);

  const handleClose = useCallback(() => setOpen(false), []);

  return (
    <>
      <TouchableOpacity
        style={styles.inlineBtn}
        onPress={handleOpen}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        activeOpacity={0.75}
      >
        <Text style={styles.inlineSparkle}>✦</Text>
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

  // Inline variant — coral pill matching the floating guide's visual identity
  inlineBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "rgba(232,72,85,0.10)",
    borderWidth: 0.8,
    borderColor: "rgba(232,72,85,0.28)",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: CORAL,
    shadowOpacity: 0.18,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  inlineSparkle: {
    fontSize: 12,
    color: CORAL,
    opacity: 0.88,
  },
});
