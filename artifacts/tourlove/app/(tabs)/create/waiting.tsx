/**
 * Waiting screen — shown when a memory is published but not yet experienced.
 * Emotional tone: anticipatory, delicate, already released into the world.
 */
import { Feather } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useGetTour } from "@workspace/api-client-react";
import { InlineGuideButton } from "@/components/LumoraGuide";

function timeAgo(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const days = Math.floor(ms / 86400000);
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days}d ago`;
  if (days < 30) return `${Math.floor(days / 7)}w ago`;
  if (days < 365) return `${Math.floor(days / 30)}mo ago`;
  return `${Math.floor(days / 365)}y ago`;
}

export default function WaitingScreen() {
  const insets = useSafeAreaInsets();
  const { tourId, tourCode } = useLocalSearchParams<{ tourId: string; tourCode: string }>();
  const id = parseInt(tourId ?? "0", 10);
  const code = tourCode ?? "";

  const { data: tour, isLoading } = useGetTour(id);
  const [copied, setCopied] = useState(false);
  const glowAnim = useRef(new Animated.Value(0)).current;

  const paddingTop    = Platform.OS === "web" ? 60 : insets.top + 12;
  const paddingBottom = Platform.OS === "web" ? 40 : insets.bottom + 24;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, { toValue: 1, duration: 2400, useNativeDriver: true }),
        Animated.timing(glowAnim, { toValue: 0, duration: 2400, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  const glowOpacity = glowAnim.interpolate({ inputRange: [0, 1], outputRange: [0.28, 0.68] });

  // ─── Edit state ──────────────────────────────────────────────────────────────
  const editExhausted = (tour?.editCount ?? 0) >= 1;

  // ─── Actions ─────────────────────────────────────────────────────────────────

  async function handleCopy() {
    await Clipboard.setStringAsync(code);
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  }

  async function handleShare() {
    try {
      await Share.share({
        message: `Enter code ${code} in Lumora to begin the journey "${tour?.title ?? "a memory made for you"}".`,
        title: tour?.title ?? "A memory for you",
      });
    } catch {
      // user dismissed or share not available — fall back to copy
      handleCopy();
    }
  }

  function handlePreviewAgain() {
    router.push({
      pathname: "/(tabs)/create/preview",
      params: {
        tourId,
        tourCode: code,
        returnToWaiting: "true",
        editExhausted: editExhausted ? "true" : "false",
      },
    });
  }

  function handleMakeFinalChanges() {
    router.push({
      pathname: "/(tabs)/create/waypoints",
      params: { tourId, tourCode: code, isEditMode: "true", returnToWaiting: "true" },
    });
  }

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#FF9F1C" size="large" />
      </View>
    );
  }

  const stopCount   = tour?.waypoints?.length ?? 0;
  const hasSoundtrack = !!tour?.soundtrackUrl;
  const createdAt   = tour?.createdAt ? timeAgo(tour.createdAt) : "";

  return (
    <LinearGradient
      colors={["#1A0D00", "#2A1500", "#0D0900"]}
      style={[styles.gradient, { paddingTop, paddingBottom }]}
    >
      {/* Back + guide row */}
      <View style={[styles.topRow, { top: paddingTop - 4 }]}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.back()}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Feather name="arrow-left" size={20} color="rgba(255,255,255,0.5)" />
        </TouchableOpacity>
        <InlineGuideButton screenKey={editExhausted ? "waiting-exhausted" : "waiting"} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Pulsing glyph */}
        <View style={styles.glyphWrap}>
          <Animated.View style={[styles.glyphGlow, { opacity: glowOpacity }]} />
          <Text style={styles.glyph}>✦</Text>
        </View>

        <Text style={styles.statusLabel}>Out in the world</Text>
        <Text style={styles.title} numberOfLines={2}>{tour?.title ?? "—"}</Text>
        <Text style={styles.creator}>by {tour?.creatorName ?? "—"}</Text>

        {/* Meta chips */}
        <View style={styles.metaRow}>
          <View style={styles.metaPill}>
            <Feather name="map-pin" size={11} color="rgba(255,159,28,0.75)" />
            <Text style={styles.metaText}>{stopCount} {stopCount === 1 ? "stop" : "stops"}</Text>
          </View>
          {hasSoundtrack && (
            <View style={styles.metaPill}>
              <Feather name="music" size={11} color="rgba(255,159,28,0.75)" />
              <Text style={styles.metaText}>Soundtrack</Text>
            </View>
          )}
          <View style={styles.metaPill}>
            <Feather name="clock" size={11} color="rgba(255,159,28,0.75)" />
            <Text style={styles.metaText}>{createdAt}</Text>
          </View>
        </View>

        {/* Share code card — tap to copy */}
        <View style={styles.codeSection}>
          <Text style={styles.codeLabel}>Share code</Text>
          <TouchableOpacity style={styles.codeCard} onPress={handleCopy} activeOpacity={0.82}>
            <Text style={styles.codeText}>{code}</Text>
            <View style={[styles.copyBadge, copied && styles.copyBadgeDone]}>
              <Feather name={copied ? "check" : "copy"} size={14} color={copied ? "#1A0D00" : "#FF9F1C"} />
              <Text style={[styles.copyText, copied && styles.copyTextDone]}>
                {copied ? "Copied!" : "Tap to copy"}
              </Text>
            </View>
          </TouchableOpacity>
          <Text style={styles.codeHint}>Waiting for someone to begin this journey.</Text>
        </View>

        {/* CTAs */}
        <View style={styles.actions}>

          {/* Primary: Share Journey — opens native share sheet */}
          <TouchableOpacity style={styles.actionPrimary} onPress={handleShare} activeOpacity={0.85}>
            <Feather name="send" size={17} color="#1A0D00" />
            <Text style={styles.actionPrimaryText}>Share Journey</Text>
          </TouchableOpacity>

          {/* Secondary: Preview Journey */}
          <TouchableOpacity style={styles.actionSecondaryFull} onPress={handlePreviewAgain} activeOpacity={0.82}>
            <Feather name="play" size={15} color="rgba(255,255,255,0.7)" />
            <Text style={styles.actionSecondaryText}>Preview Journey</Text>
          </TouchableOpacity>

          {/* Final edit — conditional on edit availability */}
          {editExhausted ? (
            <View style={styles.exhaustedBlock}>
              <Feather name="lock" size={13} color="rgba(255,255,255,0.2)" />
              <Text style={styles.exhaustedLabel}>Final revision already used</Text>
            </View>
          ) : (
            <>
              <TouchableOpacity style={styles.finalEditBtn} onPress={handleMakeFinalChanges} activeOpacity={0.78}>
                <Feather name="edit-2" size={14} color="rgba(255,159,28,0.6)" />
                <Text style={styles.finalEditText}>Make Final Changes</Text>
              </TouchableOpacity>
              <Text style={styles.finalEditHint}>
                One edit allowed. You'll preview and re-approve before it goes live again.
              </Text>
            </>
          )}
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient:            { flex: 1 },
  center:              { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#1A0D00" },

  topRow:              { position: "absolute", left: 20, right: 20, flexDirection: "row", justifyContent: "space-between", alignItems: "center", zIndex: 10, paddingHorizontal: 0, paddingVertical: 8 },
  backBtn:             { padding: 8 },

  scroll:              { flex: 1 },
  scrollContent:       { alignItems: "center", paddingHorizontal: 28, paddingTop: 68, paddingBottom: 24 },

  glyphWrap:           { alignItems: "center", justifyContent: "center", marginBottom: 18 },
  glyphGlow:           { position: "absolute", width: 108, height: 108, borderRadius: 54, backgroundColor: "#FF9F1C" },
  glyph:               { fontSize: 48, color: "#FF9F1C", fontFamily: "Inter_700Bold", zIndex: 1 },

  statusLabel:         { fontSize: 12, fontFamily: "Inter_500Medium", color: "rgba(255,159,28,0.7)", letterSpacing: 2, textTransform: "uppercase", marginBottom: 10 },
  title:               { fontSize: 28, fontFamily: "Inter_700Bold", color: "#fff", textAlign: "center", lineHeight: 34, marginBottom: 6 },
  creator:             { fontSize: 14, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.42)", marginBottom: 22 },

  metaRow:             { flexDirection: "row", gap: 8, flexWrap: "wrap", justifyContent: "center", marginBottom: 32 },
  metaPill:            { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: "rgba(255,159,28,0.1)", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  metaText:            { fontSize: 12, fontFamily: "Inter_500Medium", color: "rgba(255,159,28,0.75)" },

  codeSection:         { width: "100%", alignItems: "center", marginBottom: 30 },
  codeLabel:           { fontSize: 11, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.32)", letterSpacing: 1.5, textTransform: "uppercase", marginBottom: 10 },
  codeCard:            { width: "100%", backgroundColor: "rgba(255,255,255,0.05)", borderRadius: 18, borderWidth: 1, borderColor: "rgba(255,159,28,0.18)", padding: 20, alignItems: "center", gap: 12 },
  codeText:            { fontSize: 36, fontFamily: "Inter_700Bold", color: "#FF9F1C", letterSpacing: 7 },
  copyBadge:           { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(255,159,28,0.12)", borderRadius: 16, paddingHorizontal: 14, paddingVertical: 7 },
  copyBadgeDone:       { backgroundColor: "#FF9F1C" },
  copyText:            { fontSize: 13, fontFamily: "Inter_600SemiBold", color: "#FF9F1C" },
  copyTextDone:        { color: "#1A0D00" },
  codeHint:            { fontSize: 12, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.28)", marginTop: 10, textAlign: "center", fontStyle: "italic" },

  actions:             { width: "100%", gap: 10 },
  actionPrimary:       { backgroundColor: "#FF9F1C", borderRadius: 16, paddingVertical: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, shadowColor: "#FF9F1C", shadowOpacity: 0.32, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  actionPrimaryText:   { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#1A0D00" },
  actionSecondaryFull: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: "rgba(255,255,255,0.07)", borderRadius: 14, paddingVertical: 14 },
  actionSecondaryText: { fontSize: 14, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.7)" },

  finalEditBtn:        { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingVertical: 12, backgroundColor: "rgba(255,159,28,0.05)", borderRadius: 12, borderWidth: 1, borderColor: "rgba(255,159,28,0.14)", marginTop: 4 },
  finalEditText:       { fontSize: 14, fontFamily: "Inter_500Medium", color: "rgba(255,159,28,0.6)" },
  finalEditHint:       { fontSize: 11, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.18)", textAlign: "center", fontStyle: "italic", paddingHorizontal: 12, marginTop: 2 },

  exhaustedBlock:      { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingVertical: 12, marginTop: 4 },
  exhaustedLabel:      { fontSize: 13, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.2)", fontStyle: "italic" },
});
