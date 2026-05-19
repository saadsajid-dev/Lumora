/**
 * CinematicSplash — the very first thing the user sees.
 *
 * Renders as an absoluteFill overlay over the app tree immediately
 * after fonts are loaded. Plays a ~3.4 s cinematic sequence then
 * calls onFinish() to unmount itself and reveal the app underneath.
 *
 * Tap anywhere to skip.
 */
import { LinearGradient } from "expo-linear-gradient";
import React, { useCallback, useEffect, useRef } from "react";
import {
  Animated,
  Dimensions,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

const { width: SW, height: SH } = Dimensions.get("window");
const CORAL = "#E84855";

// ─── Ambient particles ────────────────────────────────────────────────────────
// [xFraction, yFraction, size, delayMs]
const PARTICLES: Array<[number, number, number, number]> = [
  [0.12, 0.22, 2.0, 180],
  [0.85, 0.18, 1.5, 420],
  [0.72, 0.35, 2.5, 280],
  [0.22, 0.58, 1.5, 550],
  [0.90, 0.55, 2.0, 350],
  [0.08, 0.78, 1.5, 640],
  [0.62, 0.72, 2.0, 200],
  [0.40, 0.15, 1.5, 480],
  [0.55, 0.82, 2.0, 320],
  [0.92, 0.78, 1.5, 160],
];

function Particle({
  xf,
  yf,
  size,
  delay,
}: {
  xf: number;
  yf: number;
  size: number;
  delay: number;
}) {
  const opacity = useRef(new Animated.Value(0)).current;
  const ty = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.delay(delay),
      Animated.loop(
        Animated.parallel([
          Animated.sequence([
            Animated.timing(opacity, {
              toValue: 0.5,
              duration: 800,
              useNativeDriver: true,
            }),
            Animated.timing(opacity, {
              toValue: 0.08,
              duration: 1100,
              useNativeDriver: true,
            }),
          ]),
          Animated.sequence([
            Animated.timing(ty, {
              toValue: -9,
              duration: 1900,
              useNativeDriver: true,
            }),
            Animated.timing(ty, {
              toValue: 0,
              duration: 1900,
              useNativeDriver: true,
            }),
          ]),
        ])
      ),
    ]).start();
  }, []);

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: xf * SW - size / 2,
        top: yf * SH - size / 2,
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: CORAL,
        opacity,
        transform: [{ translateY: ty }],
      }}
    />
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

type Props = { onFinish: () => void };

export function CinematicSplash({ onFinish }: Props) {
  const finished = useRef(false);

  const containerOpacity = useRef(new Animated.Value(1)).current;
  const glowScale        = useRef(new Animated.Value(0.35)).current;
  const glowOpacity      = useRef(new Animated.Value(0)).current;
  const haloOpacity      = useRef(new Animated.Value(0)).current;
  const ringOpacity      = useRef(new Animated.Value(0)).current;
  const ringScale        = useRef(new Animated.Value(0.65)).current;
  const markOpacity      = useRef(new Animated.Value(0)).current;
  const markScale        = useRef(new Animated.Value(0.35)).current;
  const wordmarkOpacity  = useRef(new Animated.Value(0)).current;
  const wordmarkY        = useRef(new Animated.Value(16)).current;
  const lineWidth        = useRef(new Animated.Value(0)).current;
  const taglineOpacity   = useRef(new Animated.Value(0)).current;

  const dismiss = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    Animated.timing(containerOpacity, {
      toValue: 0,
      duration: 480,
      useNativeDriver: true,
    }).start(onFinish);
  }, [onFinish]);

  useEffect(() => {
    const anim = Animated.parallel([
      // ── 1. Glow bloom ─────────────────────────────────────────
      Animated.timing(glowOpacity, {
        toValue: 0.75,
        duration: 1100,
        useNativeDriver: true,
      }),
      Animated.spring(glowScale, {
        toValue: 1,
        tension: 20,
        friction: 8,
        useNativeDriver: true,
      }),

      // ── 2. Outer halo (100ms) ──────────────────────────────────
      Animated.sequence([
        Animated.delay(100),
        Animated.timing(haloOpacity, {
          toValue: 0.30,
          duration: 1000,
          useNativeDriver: true,
        }),
      ]),

      // ── 3. Ring circle (320ms) ─────────────────────────────────
      Animated.sequence([
        Animated.delay(320),
        Animated.parallel([
          Animated.timing(ringOpacity, {
            toValue: 1,
            duration: 650,
            useNativeDriver: true,
          }),
          Animated.spring(ringScale, {
            toValue: 1,
            tension: 55,
            friction: 11,
            useNativeDriver: true,
          }),
        ]),
      ]),

      // ── 4. Sparkle mark (560ms) ────────────────────────────────
      Animated.sequence([
        Animated.delay(560),
        Animated.parallel([
          Animated.timing(markOpacity, {
            toValue: 1,
            duration: 700,
            useNativeDriver: true,
          }),
          Animated.spring(markScale, {
            toValue: 1,
            tension: 60,
            friction: 9,
            useNativeDriver: true,
          }),
        ]),
      ]),

      // ── 5. Wordmark (1050ms) ───────────────────────────────────
      Animated.sequence([
        Animated.delay(1050),
        Animated.parallel([
          Animated.timing(wordmarkOpacity, {
            toValue: 1,
            duration: 700,
            useNativeDriver: true,
          }),
          Animated.timing(wordmarkY, {
            toValue: 0,
            duration: 700,
            useNativeDriver: true,
          }),
        ]),
      ]),

      // ── 6. Accent line (1200ms) ────────────────────────────────
      Animated.sequence([
        Animated.delay(1200),
        Animated.timing(lineWidth, {
          toValue: 36,
          duration: 600,
          useNativeDriver: false,
        }),
      ]),

      // ── 7. Tagline (1750ms) ────────────────────────────────────
      Animated.sequence([
        Animated.delay(1750),
        Animated.timing(taglineOpacity, {
          toValue: 0.40,
          duration: 600,
          useNativeDriver: true,
        }),
      ]),

      // ── 8. Fade out at 2900ms ──────────────────────────────────
      Animated.sequence([
        Animated.delay(2900),
        Animated.timing(containerOpacity, {
          toValue: 0,
          duration: 680,
          useNativeDriver: true,
        }),
      ]),
    ]);

    anim.start(() => {
      if (!finished.current) {
        finished.current = true;
        onFinish();
      }
    });

    return () => anim.stop();
  }, []);

  return (
    <Pressable style={StyleSheet.absoluteFill} onPress={dismiss}>
      <Animated.View
        style={[styles.root, { opacity: containerOpacity }]}
        pointerEvents="box-none"
      >
        {/* Background gradient */}
        <LinearGradient
          colors={["#07011A", "#0C0220", "#050011"]}
          locations={[0, 0.55, 1]}
          style={StyleSheet.absoluteFill}
        />

        {/* Particles */}
        {PARTICLES.map(([xf, yf, size, delay], i) => (
          <Particle key={i} xf={xf} yf={yf} size={size} delay={delay} />
        ))}

        {/* Outer halo — very soft, wide */}
        <Animated.View
          style={[styles.outerHalo, { opacity: haloOpacity }]}
          pointerEvents="none"
        />

        {/* Core glow bloom */}
        <Animated.View
          style={[
            styles.glowBloom,
            { opacity: glowOpacity, transform: [{ scale: glowScale }] },
          ]}
          pointerEvents="none"
        />

        {/* ── Logo group ─────────────────────────────────────── */}
        <View style={styles.logoGroup}>
          {/* Ring */}
          <Animated.View
            style={[
              styles.ring,
              { opacity: ringOpacity, transform: [{ scale: ringScale }] },
            ]}
          >
            {/* Sparkle ✦ mark */}
            <Animated.View
              style={[
                styles.markWrap,
                { opacity: markOpacity, transform: [{ scale: markScale }] },
              ]}
            >
              <Text style={styles.markSparkle}>✦</Text>
            </Animated.View>
          </Animated.View>

          {/* Wordmark */}
          <Animated.View
            style={[
              styles.wordmarkWrap,
              {
                opacity: wordmarkOpacity,
                transform: [{ translateY: wordmarkY }],
              },
            ]}
          >
            <Text style={styles.wordmark}>LUMORA</Text>
          </Animated.View>

          {/* Accent line */}
          <Animated.View style={[styles.accentLine, { width: lineWidth }]} />

          {/* Tagline */}
          <Animated.View style={{ opacity: taglineOpacity }}>
            <Text style={styles.tagline}>leave something behind</Text>
          </Animated.View>
        </View>
      </Animated.View>
    </Pressable>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 9999,
    alignItems: "center",
    justifyContent: "center",
  },

  outerHalo: {
    position: "absolute",
    alignSelf: "center",
    width: 380,
    height: 380,
    borderRadius: 190,
    backgroundColor: "rgba(232,72,85,0.055)",
    top: SH / 2 - 190,
  },

  glowBloom: {
    position: "absolute",
    alignSelf: "center",
    width: 210,
    height: 210,
    borderRadius: 105,
    backgroundColor: "rgba(232,72,85,0.18)",
    top: SH / 2 - 105,
    ...(Platform.OS !== "android"
      ? {
          shadowColor: CORAL,
          shadowOpacity: 0.55,
          shadowRadius: 48,
          shadowOffset: { width: 0, height: 0 },
        }
      : {}),
  },

  logoGroup: {
    alignItems: "center",
    gap: 18,
  },

  ring: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 0.8,
    borderColor: "rgba(232,72,85,0.42)",
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS !== "android"
      ? {
          shadowColor: CORAL,
          shadowOpacity: 0.30,
          shadowRadius: 22,
          shadowOffset: { width: 0, height: 0 },
        }
      : {}),
  },

  markWrap: {
    alignItems: "center",
    justifyContent: "center",
  },

  markSparkle: {
    fontSize: 34,
    color: CORAL,
    ...(Platform.OS !== "android"
      ? {
          shadowColor: CORAL,
          shadowOpacity: 0.90,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 0 },
        }
      : {}),
  },

  wordmarkWrap: {
    alignItems: "center",
  },

  wordmark: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    color: "rgba(255,255,255,0.93)",
    letterSpacing: 11,
    paddingLeft: 11,
  },

  accentLine: {
    height: 0.6,
    backgroundColor: "rgba(232,72,85,0.50)",
    marginTop: -8,
  },

  tagline: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.5)",
    letterSpacing: 2.8,
    marginTop: -4,
  },
});
