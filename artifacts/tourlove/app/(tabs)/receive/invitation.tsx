/**
 * Invitation screen — the emotional gateway before a journey begins.
 * Shown after a valid code is entered or when previewing an unopened received journey.
 * The receiver chooses: Begin Now or Save For Later.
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

function getInitials(name: string): string {
  return name.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2);
}

export default function InvitationScreen() {
  const insets = useSafeAreaInsets();
  const { receivedTour } = useTour();
  const recordReceived = useRecordReceivedJourney();

  const breatheAnim = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 900, useNativeDriver: true }).start();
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

  const pal = getSenderPalette(receivedTour.creatorName);
  const stopCount = receivedTour.waypoints?.length ?? 0;
  const hasSoundtrack = Boolean(receivedTour.soundtrackUrl);

  const glowOpacity = breatheAnim.interpolate({ inputRange: [0, 1], outputRange: [0.18, 0.45] });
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
    <Animated.View style={[styles.root, { opacity: fadeAnim }]}>
      <LinearGradient
        colors={[pal.surface, "#09070C", "#060408"]}
        locations={[0, 0.42, 1]}
        style={StyleSheet.absoluteFill}
      />

      {/* Sender palette ambient glow */}
      <Animated.View
        style={[styles.ambientGlow, { backgroundColor: pal.accent, opacity: glowOpacity }]}
        pointerEvents="none"
      />

      {/* Top nav */}
      <View style={[styles.topBar, { paddingTop: pt }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} activeOpacity={0.7}>
          <Feather name="arrow-left" size={18} color="rgba(255,255,255,0.4)" />
        </TouchableOpacity>
      </View>

      {/* Main content */}
      <View style={styles.body}>

        {/* Breathing sender avatar */}
        <Animated.View
          style={[styles.avatarRing, { borderColor: pal.border, transform: [{ scale: ringScale }] }]}
        >
          <View style={[styles.avatarInner, { backgroundColor: pal.surface }]}>
            <Text style={[styles.avatarInitials, { color: pal.text }]}>
              {getInitials(receivedTour.creatorName)}
            </Text>
          </View>
        </Animated.View>

        {/* From label */}
        <Text style={[styles.fromLabel, { color: pal.accent }]}>
          from {receivedTour.creatorName}
        </Text>

        {/* Memory title */}
        <Text style={styles.title}>{receivedTour.title}</Text>

        {/* Journey detail pills */}
        <View style={styles.pills}>
          {stopCount > 0 && (
            <View style={[styles.pill, { borderColor: `${pal.accent}28` }]}>
              <Feather name="map-pin" size={11} color={pal.accent} />
              <Text style={[styles.pillText, { color: pal.accent }]}>
                {stopCount} {stopCount === 1 ? "stop" : "stops"}
              </Text>
            </View>
          )}
          {hasSoundtrack && (
            <View style={[styles.pill, { borderColor: `${pal.accent}28` }]}>
              <Feather name="music" size={11} color={pal.accent} />
              <Text style={[styles.pillText, { color: pal.accent }]}>soundtrack</Text>
            </View>
          )}
        </View>

        {/* Emotional copy */}
        <Text style={styles.copy}>
          Someone made this for you.{"\n"}Begin when you are ready.
        </Text>

      </View>

      {/* CTAs */}
      <View style={[styles.ctas, { paddingBottom: pb }]}>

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
          style={[styles.saveBtn, { borderColor: `${pal.accent}30` }]}
          onPress={handleSaveForLater}
          activeOpacity={0.78}
          disabled={recordReceived.isPending}
        >
          <Feather name="bookmark" size={15} color={pal.accent} />
          <Text style={[styles.saveText, { color: pal.accent }]}>Save For Later</Text>
        </TouchableOpacity>

      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#060408" },
  topBar: { paddingHorizontal: 20, paddingBottom: 12 },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.06)",
    alignItems: "center",
    justifyContent: "center",
  },
  ambientGlow: {
    position: "absolute",
    top: -100,
    left: "50%" as unknown as number,
    marginLeft: -150,
    width: 300,
    height: 300,
    borderRadius: 150,
  },
  body: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  avatarRing: {
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 26,
  },
  avatarInner: {
    width: 94,
    height: 94,
    borderRadius: 47,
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
    letterSpacing: 1.2,
    textTransform: "uppercase",
    opacity: 0.9,
    marginBottom: 10,
  },
  title: {
    fontSize: 30,
    fontFamily: "Inter_700Bold",
    color: "#FFFFFF",
    textAlign: "center",
    letterSpacing: -0.5,
    lineHeight: 36,
    marginBottom: 26,
  },
  pills: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 32,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  pillText: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
  },
  copy: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.32)",
    textAlign: "center",
    lineHeight: 22,
  },
  ctas: {
    paddingHorizontal: 24,
    gap: 12,
  },
  beginBtn: {
    height: 54,
    borderRadius: 14,
    overflow: "hidden",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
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
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    backgroundColor: "rgba(255,255,255,0.03)",
  },
  saveText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
});
