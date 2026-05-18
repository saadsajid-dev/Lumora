/**
 * Invitation screen — the cinematic reveal moment.
 * THE emotional gateway between sealed code and immersive journey.
 * Palette: unified with code-entry screen and navigate experience.
 * Memory materializes in three stages: sender → title → actions.
 */
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import React, { useEffect, useRef } from "react";
import {
  Animated,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRecordReceivedJourney } from "@workspace/api-client-react";
import { useTour } from "@/context/TourContext";
import { getSenderPalette } from "@/constants/colors";

const CORAL = "#E84855";

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export default function InvitationScreen() {
  const insets = useSafeAreaInsets();
  const { receivedTour } = useTour();
  const recordReceived = useRecordReceivedJourney();

  // Staggered materialization: glow → avatar → content → CTAs
  const glowAnim = useRef(new Animated.Value(0)).current;
  const avatarAnim = useRef(new Animated.Value(0)).current;
  const contentAnim = useRef(new Animated.Value(0)).current;
  const ctaAnim = useRef(new Animated.Value(0)).current;
  const breatheAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Memory materializes in sequence
    Animated.stagger(130, [
      Animated.timing(glowAnim, { toValue: 1, duration: 900, useNativeDriver: true }),
      Animated.timing(avatarAnim, { toValue: 1, duration: 620, useNativeDriver: true }),
      Animated.timing(contentAnim, { toValue: 1, duration: 560, useNativeDriver: true }),
      Animated.timing(ctaAnim, { toValue: 1, duration: 460, useNativeDriver: true }),
    ]).start();

    // Avatar ring breathes continuously
    Animated.loop(
      Animated.sequence([
        Animated.timing(breatheAnim, { toValue: 1, duration: 2600, useNativeDriver: true }),
        Animated.timing(breatheAnim, { toValue: 0, duration: 2600, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  if (!receivedTour) {
    router.replace("/(tabs)/receive");
    return null;
  }

  // Sender palette is used only for the avatar inner circle — personal identity only.
  // All atmospheric elements use the unified app coral palette.
  const pal = getSenderPalette(receivedTour.creatorName);
  const stopCount = receivedTour.waypoints?.length ?? 0;
  const hasSoundtrack = Boolean(receivedTour.soundtrackUrl);

  const glowOpacity = glowAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 0.22] });
  const avatarTranslateY = avatarAnim.interpolate({ inputRange: [0, 1], outputRange: [22, 0] });
  const contentTranslateY = contentAnim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] });
  const ctaTranslateY = ctaAnim.interpolate({ inputRange: [0, 1], outputRange: [28, 0] });
  const ringOpacity = breatheAnim.interpolate({ inputRange: [0, 1], outputRange: [0.22, 0.52] });
  const ringScale = breatheAnim.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1.03] });

  function handleBeginNow() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    recordReceived.mutate(
      { tourId: receivedTour!.id, data: { isStarted: true } },
      { onSettled: () => router.replace("/(tabs)/receive/navigate") }
    );
  }

  function handleSaveForLater() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    recordReceived.mutate(
      { tourId: receivedTour!.id, data: {} },
      { onSettled: () => router.replace("/(tabs)") }
    );
  }

  const pt = insets.top + 12;
  const pb = Math.max(insets.bottom, 20) + 20;

  return (
    <View style={styles.root}>
      {/* Unified cinematic background — continuous with code-entry + navigate */}
      <LinearGradient
        colors={["#100A14", "#0A0710", "#070508"]}
        locations={[0, 0.5, 1]}
        style={StyleSheet.absoluteFill}
      />

      {/* Coral atmospheric glow — consistent app identity */}
      <Animated.View style={[styles.ambientGlow, { opacity: glowOpacity }]} pointerEvents="none" />

      {/* Top nav */}
      <View style={[styles.topBar, { paddingTop: pt }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} activeOpacity={0.7}>
          <Feather name="arrow-left" size={18} color="rgba(255,255,255,0.4)" />
        </TouchableOpacity>
      </View>

      {/* Body */}
      <View style={styles.body}>

        {/* ① Sender avatar — first to materialize */}
        <Animated.View
          style={[
            styles.avatarSection,
            { opacity: avatarAnim, transform: [{ translateY: avatarTranslateY }] },
          ]}
        >
          <Animated.View
            style={[
              styles.avatarRing,
              { opacity: ringOpacity, transform: [{ scale: ringScale }] },
            ]}
          >
            <View style={[styles.avatarInner, { backgroundColor: pal.surface }]}>
              <Text style={[styles.avatarInitials, { color: pal.text }]}>
                {getInitials(receivedTour.creatorName)}
              </Text>
            </View>
          </Animated.View>

          <Text style={styles.fromLabel}>from {receivedTour.creatorName}</Text>
        </Animated.View>

        {/* ② Memory details — second to materialize */}
        <Animated.View
          style={[
            styles.contentSection,
            { opacity: contentAnim, transform: [{ translateY: contentTranslateY }] },
          ]}
        >
          <Text style={styles.title}>{receivedTour.title}</Text>

          {(stopCount > 0 || hasSoundtrack) && (
            <View style={styles.pills}>
              {stopCount > 0 && (
                <View style={styles.pill}>
                  <Feather name="map-pin" size={11} color="rgba(232,72,85,0.65)" />
                  <Text style={styles.pillText}>
                    {stopCount} {stopCount === 1 ? "stop" : "stops"}
                  </Text>
                </View>
              )}
              {hasSoundtrack && (
                <View style={styles.pill}>
                  <Feather name="music" size={11} color="rgba(232,72,85,0.65)" />
                  <Text style={styles.pillText}>soundtrack</Text>
                </View>
              )}
            </View>
          )}

          <Text style={styles.copy}>
            Someone made this for you.{"\n"}Begin when you are ready.
          </Text>
        </Animated.View>

      </View>

      {/* ③ Action buttons — last to arrive */}
      <Animated.View
        style={[
          styles.ctas,
          { paddingBottom: pb, opacity: ctaAnim, transform: [{ translateY: ctaTranslateY }] },
        ]}
      >
        <TouchableOpacity
          style={styles.beginBtn}
          onPress={handleBeginNow}
          activeOpacity={0.88}
          disabled={recordReceived.isPending}
        >
          <LinearGradient
            colors={["#E84855", "#C93842"]}
            style={StyleSheet.absoluteFill}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
          />
          <Feather name="compass" size={16} color="#fff" />
          <Text style={styles.beginText}>Begin Now</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.saveBtn}
          onPress={handleSaveForLater}
          activeOpacity={0.78}
          disabled={recordReceived.isPending}
        >
          <Feather name="bookmark" size={15} color="rgba(232,72,85,0.6)" />
          <Text style={styles.saveText}>Save For Later</Text>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#070508" },

  ambientGlow: {
    position: "absolute",
    alignSelf: "center",
    top: -80,
    width: 380,
    height: 300,
    borderRadius: 190,
    backgroundColor: CORAL,
    transform: [{ scaleY: 0.6 }],
  },

  topBar: { paddingHorizontal: 20, paddingBottom: 12 },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: "rgba(255,255,255,0.07)",
    alignItems: "center",
    justifyContent: "center",
  },

  body: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    gap: 34,
  },

  // ── Avatar section ────────────────────────────────────────────────────────
  avatarSection: { alignItems: "center", gap: 18 },
  avatarRing: {
    width: 114,
    height: 114,
    borderRadius: 57,
    borderWidth: 1.5,
    borderColor: CORAL,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInner: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: {
    fontSize: 30,
    fontFamily: "Inter_700Bold",
    letterSpacing: 1,
  },
  fromLabel: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    color: "rgba(232,72,85,0.72)",
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },

  // ── Memory content section ────────────────────────────────────────────────
  contentSection: { alignItems: "center", gap: 20 },
  title: {
    fontSize: 30,
    fontFamily: "Inter_700Bold",
    color: "#FFFFFF",
    textAlign: "center",
    letterSpacing: -0.5,
    lineHeight: 36,
  },
  pills: { flexDirection: "row", gap: 10 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(232,72,85,0.22)",
    backgroundColor: "rgba(232,72,85,0.05)",
  },
  pillText: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    color: "rgba(232,72,85,0.65)",
  },
  copy: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.28)",
    textAlign: "center",
    lineHeight: 22,
  },

  // ── CTAs ──────────────────────────────────────────────────────────────────
  ctas: { paddingHorizontal: 24, gap: 12 },
  beginBtn: {
    height: 54,
    borderRadius: 16,
    overflow: "hidden",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    shadowColor: CORAL,
    shadowOpacity: 0.32,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 7 },
    elevation: 7,
  },
  beginText: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
    color: "#fff",
  },
  saveBtn: {
    height: 50,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(232,72,85,0.22)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    backgroundColor: "rgba(232,72,85,0.04)",
  },
  saveText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(232,72,85,0.65)",
  },
});
