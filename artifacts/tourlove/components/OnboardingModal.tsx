/**
 * OnboardingModal — Lumora's first-time introduction.
 *
 * Not a tutorial. A poem.
 * Three lines appear one by one and stay — building meaning as the user
 * reads. When the composition is complete, a single "Begin" invitation
 * appears. The user controls when they enter.
 *
 * Transitions seamlessly into the persistent ✦ guide icon.
 */
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Dimensions,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const { width: SW } = Dimensions.get("window");
const CORAL = "#E84855";

// ─── Copy ─────────────────────────────────────────────────────────────────────

const LINE_1 = "Some places stay with you longer than the people in them.";
const LINE_2 =
  "Lumora lets you leave a journey through those places — stops, stories, real moments — for someone you love to discover.";
const LINE_3 = "Your first memory is waiting to be made.";

// ─── Animated line ────────────────────────────────────────────────────────────

function PoemLine({
  text,
  delay,
  style,
}: {
  text: string;
  delay: number;
  style?: object;
}) {
  const opacity = useRef(new Animated.Value(0)).current;
  const transY  = useRef(new Animated.Value(10)).current;

  useEffect(() => {
    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(transY,  { toValue: 0, duration: 900, useNativeDriver: true }),
      ]).start();
    }, delay);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Animated.Text
      style={[styles.poemLine, style, { opacity, transform: [{ translateY: transY }] }]}
    >
      {text}
    </Animated.Text>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export interface OnboardingModalProps {
  visible: boolean;
  onDismiss: () => void;
}

export function OnboardingModal({ visible, onDismiss }: OnboardingModalProps) {
  const insets      = useSafeAreaInsets();
  const [show, setShow] = useState(visible);

  const overallFade  = useRef(new Animated.Value(0)).current;
  const sparkleFade  = useRef(new Animated.Value(0)).current;
  const sparkleGlow  = useRef(new Animated.Value(0.6)).current;
  const eyebrowFade  = useRef(new Animated.Value(0)).current;
  const ctaFade      = useRef(new Animated.Value(0)).current;
  const skipFade     = useRef(new Animated.Value(0)).current;

  // ── Entry ────────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!visible) return;
    setShow(true);
    overallFade.setValue(0);

    Animated.timing(overallFade, { toValue: 1, duration: 700, useNativeDriver: true }).start();

    // Sparkle + eyebrow
    setTimeout(() => {
      Animated.timing(sparkleFade, { toValue: 1, duration: 800, useNativeDriver: true }).start();
    }, 200);
    setTimeout(() => {
      Animated.timing(eyebrowFade, { toValue: 1, duration: 700, useNativeDriver: true }).start();
    }, 700);

    // Sparkle pulse loop
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(sparkleGlow, { toValue: 1,   duration: 1400, useNativeDriver: true }),
        Animated.timing(sparkleGlow, { toValue: 0.55, duration: 1400, useNativeDriver: true }),
      ])
    );
    loop.start();

    // CTA + Skip after last line
    setTimeout(() => {
      Animated.timing(ctaFade, { toValue: 1, duration: 700, useNativeDriver: true }).start();
    }, 7800);
    setTimeout(() => {
      Animated.timing(skipFade, { toValue: 1, duration: 600, useNativeDriver: true }).start();
    }, 2200);

    return () => loop.stop();
  }, [visible]);

  // ── Dismiss ──────────────────────────────────────────────────────────────

  const dismiss = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Animated.timing(overallFade, { toValue: 0, duration: 550, useNativeDriver: true }).start(() => {
      setShow(false);
      onDismiss();
    });
  }, [onDismiss]);

  const pt = Platform.OS === "web" ? 60 : insets.top + 16;
  const pb = Platform.OS === "web" ? 48 : insets.bottom + 32;

  if (!show) return null;

  return (
    <Modal
      visible={show}
      animationType="none"
      statusBarTranslucent
      transparent
      onRequestClose={dismiss}
    >
      <Animated.View style={[styles.root, { opacity: overallFade }]}>
        <LinearGradient
          colors={["#04020A", "#0E0618", "#160824", "#08031A"]}
          style={StyleSheet.absoluteFill}
        />

        {/* Soft radial glow */}
        <View style={styles.radialGlow} pointerEvents="none" />

        {/* Skip — top right */}
        <Animated.View style={[styles.skipWrap, { paddingTop: pt, opacity: skipFade }]}>
          <TouchableOpacity
            style={styles.skipBtn}
            onPress={dismiss}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            activeOpacity={0.65}
          >
            <Text style={styles.skipText}>Skip</Text>
          </TouchableOpacity>
        </Animated.View>

        {/* Content */}
        <View style={[styles.content, { paddingTop: pt + 40, paddingBottom: pb }]}>

          {/* ✦ Sparkle */}
          <Animated.Text style={[styles.sparkle, { opacity: Animated.multiply(sparkleFade, sparkleGlow) }]}>
            ✦
          </Animated.Text>

          {/* Eyebrow */}
          <Animated.Text style={[styles.eyebrow, { opacity: eyebrowFade }]}>
            LUMORA
          </Animated.Text>

          {/* Poem */}
          <View style={styles.poem}>
            <PoemLine text={LINE_1} delay={1100} style={styles.line1} />
            <PoemLine text={LINE_2} delay={3500} style={styles.line2} />
            <PoemLine text={LINE_3} delay={6100} style={styles.line3} />
          </View>

          {/* Begin CTA */}
          <Animated.View style={[styles.ctaWrap, { opacity: ctaFade }]}>
            <TouchableOpacity
              style={styles.ctaBtn}
              onPress={dismiss}
              activeOpacity={0.88}
            >
              <Text style={styles.ctaText}>Begin</Text>
            </TouchableOpacity>
            <Text style={styles.ctaHint}>✦ the guide is always with you</Text>
          </Animated.View>
        </View>
      </Animated.View>
    </Modal>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#04020A",
  },
  radialGlow: {
    position: "absolute",
    top: "30%",
    left: SW / 2 - 140,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: "rgba(232,72,85,0.055)",
  },

  skipWrap: {
    position: "absolute",
    top: 0,
    right: 20,
    zIndex: 10,
  },
  skipBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  skipText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.30)",
    letterSpacing: 0.5,
  },

  content: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 36,
    gap: 0,
  },

  sparkle: {
    fontSize: 46,
    color: CORAL,
    marginBottom: 10,
  },
  eyebrow: {
    fontSize: 9,
    fontFamily: "Inter_700Bold",
    color: "rgba(255,255,255,0.28)",
    letterSpacing: 5.5,
    marginBottom: 44,
  },

  poem: {
    gap: 22,
    alignItems: "center",
    marginBottom: 52,
  },
  poemLine: {
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.82)",
    textAlign: "center",
    lineHeight: 28,
  },
  line1: {
    fontSize: 16,
    fontStyle: "italic",
    color: "rgba(255,255,255,0.50)",
    lineHeight: 24,
  },
  line2: {
    fontSize: 17,
    lineHeight: 27,
    color: "rgba(255,255,255,0.85)",
  },
  line3: {
    fontSize: 16,
    fontStyle: "italic",
    color: "rgba(232,72,85,0.80)",
    lineHeight: 24,
  },

  ctaWrap: {
    alignItems: "center",
    gap: 14,
    width: "100%",
  },
  ctaBtn: {
    width: "100%",
    backgroundColor: CORAL,
    borderRadius: 18,
    paddingVertical: 18,
    alignItems: "center",
    shadowColor: CORAL,
    shadowOpacity: 0.40,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 5 },
    elevation: 8,
  },
  ctaText: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: "#fff",
    letterSpacing: -0.2,
  },
  ctaHint: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.22)",
    letterSpacing: 0.5,
    fontStyle: "italic",
  },
});
