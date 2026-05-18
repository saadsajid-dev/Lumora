/**
 * Archive screen — shown when a memory is Begun (locked).
 * "This memory already became part of someone's life."
 * Read-only emotional preservation. No editing path.
 */
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { router, useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useGetTour } from "@workspace/api-client-react";
import { generateMemoirHtml } from "@/utils/memoir";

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

function stopColor(index: number, total: number): string {
  if (total === 1) return "#E84855";
  if (index === 0) return "#34C759";
  if (index === total - 1) return "#E84855";
  return "#7E57C2";
}

export default function ArchiveScreen() {
  const insets = useSafeAreaInsets();
  const { tourId, tourCode } = useLocalSearchParams<{ tourId: string; tourCode: string }>();
  const id = parseInt(tourId ?? "0", 10);
  const code = tourCode ?? "";

  const { data: tour, isLoading } = useGetTour(id);
  const [exportingMemoir, setExportingMemoir] = useState(false);

  const paddingTop = Platform.OS === "web" ? 60 : insets.top + 12;
  const paddingBottom = Platform.OS === "web" ? 40 : insets.bottom + 24;

  async function handleExportMemoir() {
    if (!tour) return;
    setExportingMemoir(true);
    try {
      const html = generateMemoirHtml({
        tour: { title: tour.title, creatorName: tour.creatorName },
        waypoints: sortedWaypoints,
        routeCoords: [],
        totalDistanceMeters: 0,
      });
      const { uri } = await Print.printToFileAsync({ html, base64: false });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: "application/pdf", dialogTitle: "Export Memoir" });
      } else {
        Alert.alert("Saved", "Memoir PDF saved to your device.");
      }
    } catch {
      Alert.alert("Export failed", "Could not generate the memoir PDF. Please try again.");
    } finally {
      setExportingMemoir(false);
    }
  }

  function handleReplayJourney() {
    router.push({
      pathname: "/(tabs)/create/preview",
      params: { tourId, tourCode: code, reviewMode: "true", archiveMode: "true" },
    });
  }

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="rgba(255,255,255,0.35)" size="large" />
      </View>
    );
  }

  const sortedWaypoints = [...(tour?.waypoints ?? [])].sort((a, b) => a.orderIndex - b.orderIndex);
  const stopCount = sortedWaypoints.length;
  const hasSoundtrack = !!tour?.soundtrackUrl;

  return (
    <LinearGradient
      colors={["#080508", "#100A10", "#180F18"]}
      style={[styles.gradient, { paddingTop, paddingBottom }]}
    >
      <TouchableOpacity
        style={styles.backBtn}
        onPress={() => router.back()}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
      >
        <Feather name="arrow-left" size={20} color="rgba(255,255,255,0.38)" />
      </TouchableOpacity>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <Text style={styles.archiveStar}>✦</Text>
        <Text style={styles.archiveLabel}>Preserved</Text>
        <Text style={styles.title} numberOfLines={2}>{tour?.title ?? "—"}</Text>
        <Text style={styles.creator}>by {tour?.creatorName ?? "—"}</Text>
        <Text style={styles.emotionalLine}>
          This memory already became{"\n"}part of someone's life.
        </Text>

        {/* Meta */}
        <View style={styles.metaRow}>
          <View style={styles.metaPill}>
            <Feather name="map-pin" size={11} color="rgba(255,255,255,0.38)" />
            <Text style={styles.metaText}>{stopCount} {stopCount === 1 ? "stop" : "stops"}</Text>
          </View>
          {hasSoundtrack && (
            <View style={styles.metaPill}>
              <Feather name="music" size={11} color="rgba(255,255,255,0.38)" />
              <Text style={styles.metaText}>Soundtrack</Text>
            </View>
          )}
          {tour?.createdAt && (
            <View style={styles.metaPill}>
              <Feather name="calendar" size={11} color="rgba(255,255,255,0.38)" />
              <Text style={styles.metaText}>{timeAgo(tour.createdAt)}</Text>
            </View>
          )}
        </View>

        <View style={styles.divider} />

        {/* Read-only stop list */}
        <Text style={styles.stopsTitle}>Journey</Text>
        {sortedWaypoints.map((wp, i) => {
          const blocks = (wp.storyBlocks as { id: string }[] | null | undefined) ?? [];
          return (
            <View key={wp.id} style={styles.stopRow}>
              <View style={[styles.stopBadge, { backgroundColor: stopColor(i, stopCount) }]}>
                <Text style={styles.stopBadgeNum}>{i + 1}</Text>
              </View>
              <View style={styles.stopBody}>
                <Text style={styles.stopTitle} numberOfLines={1}>{wp.title}</Text>
                {wp.locationRef ? (
                  <Text style={styles.stopMeta} numberOfLines={1}>{wp.locationRef}</Text>
                ) : blocks.length > 0 ? (
                  <Text style={styles.stopMeta}>{blocks.length} {blocks.length === 1 ? "moment" : "moments"}</Text>
                ) : null}
              </View>
              <Feather name="check" size={13} color="rgba(255,255,255,0.18)" />
            </View>
          );
        })}

        <View style={styles.divider} />

        {/* Lock notice */}
        <View style={styles.lockNotice}>
          <Feather name="lock" size={13} color="rgba(255,255,255,0.22)" />
          <Text style={styles.lockText}>This memory is preserved. No further edits are possible.</Text>
        </View>

        {/* Actions */}
        <View style={styles.actions}>
          <TouchableOpacity style={styles.actionReplay} onPress={handleReplayJourney} activeOpacity={0.85}>
            <Feather name="play" size={17} color="#fff" />
            <Text style={styles.actionReplayText}>Replay Journey</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionMemoir, exportingMemoir && { opacity: 0.55 }]}
            onPress={handleExportMemoir}
            disabled={exportingMemoir}
            activeOpacity={0.82}
          >
            {exportingMemoir
              ? <ActivityIndicator color="rgba(255,255,255,0.5)" size="small" />
              : <Feather name="book-open" size={16} color="rgba(255,255,255,0.5)" />
            }
            <Text style={styles.actionMemoirText}>
              {exportingMemoir ? "Generating…" : "Export Memoir PDF"}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient:        { flex: 1 },
  center:          { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#080508" },
  backBtn:         { position: "absolute", top: 60, left: 20, zIndex: 10, padding: 8 },
  scroll:          { flex: 1 },
  scrollContent:   { alignItems: "center", paddingHorizontal: 28, paddingTop: 60, paddingBottom: 28 },

  archiveStar:     { fontSize: 40, color: "rgba(255,255,255,0.18)", fontFamily: "Inter_700Bold", marginBottom: 8 },
  archiveLabel:    { fontSize: 11, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.22)", letterSpacing: 2, textTransform: "uppercase", marginBottom: 10 },
  title:           { fontSize: 26, fontFamily: "Inter_700Bold", color: "rgba(255,255,255,0.82)", textAlign: "center", lineHeight: 32, marginBottom: 6 },
  creator:         { fontSize: 13, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.28)", marginBottom: 14 },
  emotionalLine:   { fontSize: 15, fontFamily: "Inter_400Regular", fontStyle: "italic", color: "rgba(255,255,255,0.32)", textAlign: "center", lineHeight: 22, marginBottom: 22 },

  metaRow:         { flexDirection: "row", gap: 8, flexWrap: "wrap", justifyContent: "center", marginBottom: 28 },
  metaPill:        { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: "rgba(255,255,255,0.05)", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  metaText:        { fontSize: 11, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.38)" },

  divider:         { width: "100%", height: 1, backgroundColor: "rgba(255,255,255,0.06)", marginVertical: 20 },

  stopsTitle:      { alignSelf: "flex-start", fontSize: 11, fontFamily: "Inter_600SemiBold", color: "rgba(255,255,255,0.28)", letterSpacing: 1.4, textTransform: "uppercase", marginBottom: 14 },
  stopRow:         { width: "100%", flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 10 },
  stopBadge:       { width: 26, height: 26, borderRadius: 8, alignItems: "center", justifyContent: "center", flexShrink: 0, opacity: 0.55 },
  stopBadgeNum:    { fontSize: 11, fontFamily: "Inter_700Bold", color: "#fff" },
  stopBody:        { flex: 1, gap: 2 },
  stopTitle:       { fontSize: 14, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.62)" },
  stopMeta:        { fontSize: 11, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.28)" },

  lockNotice:      { flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: "rgba(255,255,255,0.04)", borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 12, alignSelf: "stretch" },
  lockText:        { flex: 1, fontSize: 12, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.22)", fontStyle: "italic" },

  actions:         { width: "100%", gap: 10, marginTop: 4 },
  actionReplay:    { backgroundColor: "rgba(255,255,255,0.09)", borderRadius: 16, paddingVertical: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  actionReplayText:{ fontSize: 16, fontFamily: "Inter_600SemiBold", color: "rgba(255,255,255,0.82)" },
  actionMemoir:    { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: "rgba(255,255,255,0.04)", borderRadius: 14, paddingVertical: 13 },
  actionMemoirText:{ fontSize: 14, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.38)" },
});
