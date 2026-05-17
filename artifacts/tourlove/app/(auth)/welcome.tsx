/**
 * Welcome — Lumora's permanent cinematic landing.
 *
 * Every time the app opens (unauthenticated), this poem plays.
 * Three lines build meaning as they appear. When the user taps "Begin",
 * the poem remains as atmosphere and the auth options rise to meet them.
 *
 * This is the emotional doorway into Lumora.
 */
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Dimensions,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const { width: SW } = Dimensions.get("window");
const CORAL = "#E84855";

// ─── Poem line (fades in + slides up, stays visible) ─────────────────────────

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
    const t = setTimeout(() => {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 950, useNativeDriver: true }),
        Animated.timing(transY,  { toValue: 0, duration: 950, useNativeDriver: true }),
      ]).start();
    }, delay);
    return () => clearTimeout(t);
  }, []);

  return (
    <Animated.Text
      style={[
        styles.poemLine,
        style,
        { opacity, transform: [{ translateY: transY }] },
      ]}
    >
      {text}
    </Animated.Text>
  );
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();

  // Phase: "poem" → "auth" after Begin is tapped
  const [phase, setPhase] = useState<"poem" | "auth">("poem");

  // Top brand
  const sparkleFade = useRef(new Animated.Value(0)).current;
  const eyebrowFade = useRef(new Animated.Value(0)).current;
  const sparkleGlow = useRef(new Animated.Value(0.6)).current;

  // CTA transitions
  const beginFade = useRef(new Animated.Value(0)).current;
  const authFade  = useRef(new Animated.Value(0)).current;
  const authSlide = useRef(new Animated.Value(18)).current;
  const skipFade  = useRef(new Animated.Value(0)).current;

  // ── Entry animations ───────────────────────────────────────────────────────

  useEffect(() => {
    // Sparkle in
    setTimeout(() => {
      Animated.timing(sparkleFade, { toValue: 1, duration: 800, useNativeDriver: true }).start();
    }, 300);

    // Eyebrow
    setTimeout(() => {
      Animated.timing(eyebrowFade, { toValue: 1, duration: 700, useNativeDriver: true }).start();
    }, 900);

    // Sparkle glow loop
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(sparkleGlow, { toValue: 1,    duration: 1500, useNativeDriver: true }),
        Animated.timing(sparkleGlow, { toValue: 0.55, duration: 1500, useNativeDriver: true }),
      ])
    );
    loop.start();

    // Begin button
    setTimeout(() => {
      Animated.timing(beginFade, { toValue: 1, duration: 700, useNativeDriver: true }).start();
    }, 7800);

    // Skip button
    setTimeout(() => {
      Animated.timing(skipFade, { toValue: 1, duration: 600, useNativeDriver: true }).start();
    }, 2400);

    return () => loop.stop();
  }, []);

  // ── Phase transition ───────────────────────────────────────────────────────

  const revealAuth = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Animated.timing(beginFade, { toValue: 0, duration: 320, useNativeDriver: true }).start(() => {
      setPhase("auth");
      Animated.parallel([
        Animated.timing(authFade,  { toValue: 1, duration: 480, useNativeDriver: true }),
        Animated.spring(authSlide, { toValue: 0, tension: 90, friction: 12, useNativeDriver: true }),
      ]).start();
    });
  }, []);

  const handleSkip = useCallback(() => {
    // Skip poem — reveal auth immediately
    Animated.timing(beginFade, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => {
      setPhase("auth");
      Animated.parallel([
        Animated.timing(authFade,  { toValue: 1, duration: 360, useNativeDriver: true }),
        Animated.timing(authSlide, { toValue: 0, duration: 360, useNativeDriver: true }),
      ]).start();
    });
  }, []);

  const pt = Platform.OS === "web" ? 60 : insets.top + 12;
  const pb = Platform.OS === "web" ? 48 : insets.bottom + 36;

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={["#04020A", "#0E0618", "#160824", "#08031A"]}
        style={StyleSheet.absoluteFill}
      />

      {/* Ambient glow */}
      <View style={styles.radialGlow} pointerEvents="none" />

      {/* Skip button (poem phase only) */}
      {phase === "poem" && (
        <Animated.View style={[styles.skipWrap, { paddingTop: pt, opacity: skipFade }]}>
          <TouchableOpacity
            style={styles.skipBtn}
            onPress={handleSkip}
            hitSlop={{ top: 12, bottom: 12, left: 16, right: 16 }}
            activeOpacity={0.65}
          >
            <Text style={styles.skipText}>Skip</Text>
          </TouchableOpacity>
        </Animated.View>
      )}

      {/* Main layout */}
      <View style={[styles.layout, { paddingTop: pt + 32, paddingBottom: pb }]}>

        {/* Brand mark */}
        <View style={styles.brand}>
          <Animated.Text
            style={[
              styles.sparkle,
              { opacity: Animated.multiply(sparkleFade, sparkleGlow) },
            ]}
          >
            ✦
          </Animated.Text>
          <Animated.Text style={[styles.eyebrow, { opacity: eyebrowFade }]}>
            LUMORA
          </Animated.Text>
        </View>

        {/* Poem */}
        <View style={styles.poem}>
          <PoemLine
            text="Some places hold more than maps can show."
            delay={1500}
            style={styles.line1}
          />
          <PoemLine
            text="Leave a journey through the places that mattered. Real stops. Real moments. Stories for someone to discover, step by step, in the world where they happened."
            delay={3900}
            style={styles.line2}
          />
          <PoemLine
            text="Memory is not where you keep it. It\u2019s where you left it."
            delay={6300}
            style={styles.line3}
          />
        </View>

        {/* CTA area */}
        <View style={styles.ctaArea}>
          {/* Phase 1: Begin */}
          {phase === "poem" && (
            <Animated.View style={[styles.beginWrap, { opacity: beginFade }]}>
              <TouchableOpacity
                style={styles.beginBtn}
                onPress={revealAuth}
                activeOpacity={0.88}
              >
                <Text style={styles.beginText}>Begin</Text>
              </TouchableOpacity>
              <Text style={styles.beginHint}>✦ your story begins here</Text>
            </Animated.View>
          )}

          {/* Phase 2: Auth options */}
          {phase === "auth" && (
            <Animated.View
              style={[
                styles.authWrap,
                {
                  opacity: authFade,
                  transform: [{ translateY: authSlide }],
                },
              ]}
            >
              <TouchableOpacity
                style={styles.registerBtn}
                onPress={() => router.push("/(auth)/register")}
                activeOpacity={0.88}
              >
                <Text style={styles.registerText}>Create an account</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.loginBtn}
                onPress={() => router.push("/(auth)/login")}
                activeOpacity={0.88}
              >
                <Text style={styles.loginText}>I already have an account</Text>
              </TouchableOpacity>
              <Text style={styles.authHint}>
                Your memories stay private. Always.
              </Text>
            </Animated.View>
          )}
        </View>
      </View>
    </View>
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
    top: "28%",
    left: SW / 2 - 150,
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: "rgba(232,72,85,0.045)",
  },

  skipWrap: {
    position: "absolute",
    top: 0,
    right: 18,
    zIndex: 10,
  },
  skipBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  skipText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.28)",
    letterSpacing: 0.4,
  },

  layout: {
    flex: 1,
    paddingHorizontal: 36,
    gap: 0,
  },

  brand: {
    alignItems: "center",
    marginBottom: 48,
  },
  sparkle: {
    fontSize: 44,
    color: CORAL,
    marginBottom: 10,
  },
  eyebrow: {
    fontSize: 9,
    fontFamily: "Inter_700Bold",
    color: "rgba(255,255,255,0.25)",
    letterSpacing: 5.5,
  },

  poem: {
    flex: 1,
    justifyContent: "center",
    gap: 24,
    marginBottom: 32,
  },
  poemLine: {
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 28,
  },
  line1: {
    fontSize: 16,
    fontStyle: "italic",
    color: "rgba(255,255,255,0.48)",
    lineHeight: 24,
  },
  line2: {
    fontSize: 17,
    color: "rgba(255,255,255,0.85)",
    lineHeight: 28,
  },
  line3: {
    fontSize: 16,
    fontStyle: "italic",
    color: "rgba(232,72,85,0.78)",
    lineHeight: 24,
  },

  ctaArea: {
    width: "100%",
    minHeight: 140,
  },

  beginWrap: {
    alignItems: "center",
    gap: 14,
  },
  beginBtn: {
    width: "100%",
    backgroundColor: CORAL,
    borderRadius: 18,
    paddingVertical: 18,
    alignItems: "center",
    shadowColor: CORAL,
    shadowOpacity: 0.38,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 5 },
    elevation: 8,
  },
  beginText: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: "#fff",
    letterSpacing: -0.2,
  },
  beginHint: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.20)",
    letterSpacing: 0.5,
    fontStyle: "italic",
  },

  authWrap: {
    gap: 12,
    alignItems: "center",
  },
  registerBtn: {
    width: "100%",
    backgroundColor: CORAL,
    borderRadius: 18,
    paddingVertical: 18,
    alignItems: "center",
    shadowColor: CORAL,
    shadowOpacity: 0.38,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 5 },
    elevation: 8,
  },
  registerText: {
    fontSize: 17,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
    letterSpacing: -0.1,
  },
  loginBtn: {
    width: "100%",
    borderRadius: 18,
    paddingVertical: 16,
    alignItems: "center",
    borderWidth: 0.8,
    borderColor: "rgba(255,255,255,0.16)",
  },
  loginText: {
    fontSize: 16,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.65)",
  },
  authHint: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.18)",
    letterSpacing: 0.3,
    marginTop: 4,
  },
});
