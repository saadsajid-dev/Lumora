/**
 * Welcome — cinematic entry screen.
 * Shows the Lumora identity and lets users choose to sign in or create an account.
 */
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import React, { useEffect, useRef } from "react";
import {
  Animated,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  const fadeAnim   = useRef(new Animated.Value(0)).current;
  const slideAnim  = useRef(new Animated.Value(24)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim,  { toValue: 1, duration: 900, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 900, useNativeDriver: true }),
    ]).start();
  }, []);

  const pt = Platform.OS === "web" ? 80 : insets.top + 40;
  const pb = Platform.OS === "web" ? 48 : insets.bottom + 32;

  return (
    <LinearGradient
      colors={["#0D0307", "#1C0812", "#2A1220"]}
      style={[styles.gradient, { paddingTop: pt, paddingBottom: pb }]}
    >
      <Animated.View style={[styles.content, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
        {/* Logo mark */}
        <View style={styles.logoWrap}>
          <View style={styles.logoMark}>
            <Feather name="map-pin" size={30} color="#fff" />
          </View>
        </View>

        {/* Brand */}
        <Text style={styles.brand}>Lumora</Text>
        <Text style={styles.tagline}>
          Pin memories.{"\n"}Share the journey.{"\n"}Let them find you in the world.
        </Text>

        {/* Decorative line */}
        <View style={styles.lineWrap}>
          <View style={styles.line} />
          <Text style={styles.lineText}>your story, placed in the world</Text>
          <View style={styles.line} />
        </View>

        {/* CTAs */}
        <View style={styles.ctas}>
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => router.push("/(auth)/register")}
            activeOpacity={0.88}
          >
            <Text style={styles.primaryBtnText}>Begin your journey</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() => router.push("/(auth)/login")}
            activeOpacity={0.88}
          >
            <Text style={styles.secondaryBtnText}>Sign in</Text>
          </TouchableOpacity>
        </View>
      </Animated.View>

      {/* Bottom poetry */}
      <Animated.Text style={[styles.poetry, { opacity: fadeAnim }]}>
        Moments worth revisiting · Places that hold meaning
      </Animated.Text>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: { flex: 1, paddingHorizontal: 32 },
  content: { flex: 1, alignItems: "center", justifyContent: "center", gap: 0 },
  logoWrap: { marginBottom: 20 },
  logoMark: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: "#E84855",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#E84855",
    shadowOpacity: 0.5,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  brand: {
    fontSize: 48,
    fontFamily: "Inter_700Bold",
    color: "#fff",
    letterSpacing: -1.5,
    marginBottom: 16,
  },
  tagline: {
    fontSize: 17,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.55)",
    textAlign: "center",
    lineHeight: 26,
    marginBottom: 40,
  },
  lineWrap: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 48, width: "100%" },
  line: { flex: 1, height: 1, backgroundColor: "rgba(255,255,255,0.12)" },
  lineText: { fontSize: 10, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.28)", letterSpacing: 0.5 },
  ctas: { width: "100%", gap: 12 },
  primaryBtn: {
    backgroundColor: "#E84855",
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: "center",
    shadowColor: "#E84855",
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  primaryBtnText: { fontSize: 17, fontFamily: "Inter_600SemiBold", color: "#fff" },
  secondaryBtn: {
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
  },
  secondaryBtnText: { fontSize: 17, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.75)" },
  poetry: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.2)",
    textAlign: "center",
    letterSpacing: 0.3,
  },
});
