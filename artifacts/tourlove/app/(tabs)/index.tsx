/**
 * Memory Library — the heart of Lumora.
 * Shows the authenticated user's created memories and received journeys.
 */
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import React, { useCallback } from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  useGetLibraryCreated,
  useGetLibraryReceived,
} from "@workspace/api-client-react";
import { useAuth } from "@/context/AuthContext";
import { useColors } from "@/hooks/useColors";

function initials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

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

const CARD_GRADIENTS: [string, string][] = [
  ["#E84855", "#C2185B"],
  ["#FF7043", "#E64A19"],
  ["#7E57C2", "#512DA8"],
  ["#26A69A", "#00796B"],
  ["#42A5F5", "#1565C0"],
];

// Emotional lifecycle states — each card communicates where the memory currently lives.
const LIFECYCLE = {
  draft: {
    label: "Draft",
    icon: null as null | "lock",
    bg: "rgba(255,255,255,0.11)",
    fg: "rgba(255,255,255,0.52)",
  },
  waiting: {
    label: "Waiting",
    icon: null as null | "lock",
    bg: "rgba(255,159,28,0.22)",
    fg: "rgba(255,214,130,0.92)",
  },
  begun: {
    label: "Begun",
    icon: "lock" as null | "lock",
    bg: "rgba(255,255,255,0.09)",
    fg: "rgba(255,255,255,0.42)",
  },
} as const;

function CreatedCard({
  item,
  index,
}: {
  item: {
    id: number;
    title: string;
    code: string;
    waypointCount: number;
    soundtrackUrl?: string | null;
    isLocked: boolean;
    isPublished: boolean;
    createdAt: string;
  };
  index: number;
}) {
  const grad = CARD_GRADIENTS[index % CARD_GRADIENTS.length];
  const lifecycleKey = item.isLocked ? "begun" : item.isPublished ? "waiting" : "draft";
  const lc = LIFECYCLE[lifecycleKey];

  function handleCardPress() {
    if (lifecycleKey === "waiting") {
      router.push({ pathname: "/(tabs)/create/waiting", params: { tourId: item.id, tourCode: item.code } });
    } else if (lifecycleKey === "begun") {
      router.push({ pathname: "/(tabs)/create/archive", params: { tourId: item.id, tourCode: item.code } });
    } else {
      router.push({ pathname: "/(tabs)/create/waypoints", params: { tourId: item.id, tourCode: item.code, isEditMode: "true" } });
    }
  }

  return (
    <TouchableOpacity
      style={styles.createdCard}
      onPress={handleCardPress}
      activeOpacity={0.88}
    >
      <LinearGradient colors={grad as [string, string]} style={styles.createdCardGrad}>
        {/* Top-right: soundtrack indicator only */}
        <View style={styles.createdCardTop}>
          {item.soundtrackUrl && (
            <View style={styles.badgeChip}>
              <Feather name="music" size={10} color="rgba(255,255,255,0.85)" />
            </View>
          )}
        </View>

        {/* Bottom: title, meta, lifecycle pill */}
        <View style={styles.createdCardBottom}>
          <Text style={styles.createdCardTitle} numberOfLines={2}>
            {item.title}
          </Text>
          <Text style={styles.createdCardMeta}>
            {item.waypointCount} {item.waypointCount === 1 ? "stop" : "stops"} · {timeAgo(item.createdAt)}
          </Text>
          <View style={[styles.lifecyclePill, { backgroundColor: lc.bg }]}>
            {lc.icon && (
              <Feather name={lc.icon} size={9} color={lc.fg} />
            )}
            <Text style={[styles.lifecycleLabel, { color: lc.fg }]}>{lc.label}</Text>
          </View>
        </View>
      </LinearGradient>
    </TouchableOpacity>
  );
}

function ReceivedRow({
  item,
  index,
}: {
  item: {
    id: number;
    tourId: number;
    tour: { id: number; code: string; title: string; creatorName: string; soundtrackUrl?: string | null; createdAt: string };
    isCompleted: boolean;
    receivedAt: string;
  };
  index: number;
}) {
  const accent = CARD_GRADIENTS[index % CARD_GRADIENTS.length][0];
  const colors = useColors();
  return (
    <TouchableOpacity
      style={[styles.receivedRow, { backgroundColor: colors.card }]}
      onPress={() =>
        router.push({
          pathname: "/(tabs)/receive/reopen",
          params: { code: item.tour.code, title: item.tour.title },
        })
      }
      activeOpacity={0.88}
    >
      <View style={[styles.receivedAccent, { backgroundColor: accent }]}>
        <Text style={styles.receivedInitials}>{initials(item.tour.creatorName)}</Text>
      </View>
      <View style={styles.receivedBody}>
        <Text style={[styles.receivedTitle, { color: colors.foreground }]} numberOfLines={1}>
          {item.tour.title}
        </Text>
        <Text style={[styles.receivedMeta, { color: colors.mutedForeground }]}>
          by {item.tour.creatorName} · {timeAgo(item.receivedAt)}
        </Text>
      </View>
      <View style={styles.receivedRight}>
        {item.isCompleted ? (
          <View style={styles.statusBadge}>
            <Feather name="check-circle" size={14} color="#26A69A" />
            <Text style={[styles.statusText, { color: "#26A69A" }]}>Done</Text>
          </View>
        ) : (
          <View style={styles.statusBadge}>
            <Feather name="navigation" size={14} color="#E84855" />
            <Text style={[styles.statusText, { color: "#E84855" }]}>Explore</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
}

export default function LibraryScreen() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const { user, logout } = useAuth();

  const { data: created, isLoading: loadingCreated, refetch: refetchCreated } = useGetLibraryCreated();
  const { data: received, isLoading: loadingReceived, refetch: refetchReceived } = useGetLibraryReceived();

  const refreshing = loadingCreated || loadingReceived;
  const onRefresh = useCallback(() => { refetchCreated(); refetchReceived(); }, [refetchCreated, refetchReceived]);

  const pt = Platform.OS === "web" ? 60 : insets.top + 12;
  const pb = Platform.OS === "web" ? 40 : insets.bottom + 16;

  return (
    <LinearGradient colors={["#FFE0E4", "#FFF9F8", "#FFF9F8"]} style={[styles.gradient, { paddingTop: pt }]}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={[styles.greeting, { color: colors.mutedForeground }]}>Welcome back,</Text>
          <Text style={[styles.displayName, { color: colors.foreground }]}>{user?.displayName ?? "…"}</Text>
        </View>
        <TouchableOpacity
          onPress={() => logout().then(() => router.replace("/(auth)/welcome"))}
          style={styles.logoutBtn}
        >
          <Feather name="log-out" size={18} color={colors.mutedForeground} />
        </TouchableOpacity>
      </View>

      {/* Quick actions */}
      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.actionPrimary}
          onPress={() => router.push("/(tabs)/create")}
          activeOpacity={0.88}
        >
          <Feather name="map-pin" size={16} color="#fff" />
          <Text style={styles.actionPrimaryText}>Create memory</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionSecondary, { backgroundColor: colors.card }]}
          onPress={() => router.push("/(tabs)/receive")}
          activeOpacity={0.88}
        >
          <Feather name="gift" size={16} color={colors.primary} />
          <Text style={[styles.actionSecondaryText, { color: colors.primary }]}>Discover</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: pb }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        {/* My Memories */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>My Memories</Text>
            {(created?.length ?? 0) > 0 && (
              <Text style={[styles.sectionCount, { color: colors.mutedForeground }]}>{created!.length}</Text>
            )}
          </View>

          {(created?.length ?? 0) > 0 && (
            <Text style={[styles.sectionTagline, { color: colors.mutedForeground }]}>
              Your journeys live here. Tap any card to revisit or refine.
            </Text>
          )}

          {loadingCreated ? (
            <ActivityIndicator color={colors.primary} style={{ marginLeft: 24 }} />
          ) : (created?.length ?? 0) === 0 ? (
            <View style={styles.emptyCard}>
              <Feather name="map" size={28} color={colors.mutedForeground} />
              <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
                Your first memory is waiting to be made
              </Text>
              <TouchableOpacity
                onPress={() => router.push("/(tabs)/create")}
                style={[styles.emptyAction, { borderColor: colors.primary }]}
              >
                <Text style={[styles.emptyActionText, { color: colors.primary }]}>Create one</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <FlatList
              data={created}
              keyExtractor={(item) => String(item.id)}
              renderItem={({ item, index }) => <CreatedCard item={item} index={index} />}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalList}
            />
          )}
        </View>

        {/* Received Journeys */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Received Journeys</Text>
            {(received?.length ?? 0) > 0 && (
              <Text style={[styles.sectionCount, { color: colors.mutedForeground }]}>{received!.length}</Text>
            )}
          </View>

          {loadingReceived ? (
            <ActivityIndicator color={colors.primary} style={{ marginLeft: 24 }} />
          ) : (received?.length ?? 0) === 0 ? (
            <View style={styles.emptyCard}>
              <Feather name="inbox" size={28} color={colors.mutedForeground} />
              <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
                A journey made for you is out there somewhere
              </Text>
              <TouchableOpacity
                onPress={() => router.push("/(tabs)/receive")}
                style={[styles.emptyAction, { borderColor: colors.accent }]}
              >
                <Text style={[styles.emptyActionText, { color: colors.accent }]}>Enter a code</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.receivedList}>
              {received!.map((item, index) => (
                <ReceivedRow key={item.id} item={item} index={index} />
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient:           { flex: 1 },
  header:             { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", paddingHorizontal: 24, paddingBottom: 16 },
  greeting:           { fontSize: 13, fontFamily: "Inter_400Regular" },
  displayName:        { fontSize: 24, fontFamily: "Inter_700Bold", letterSpacing: -0.5 },
  logoutBtn:          { padding: 8, marginTop: 4 },
  actions:            { flexDirection: "row", gap: 10, paddingHorizontal: 24, marginBottom: 24 },
  actionPrimary:      { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: "#E84855", borderRadius: 14, paddingVertical: 14, shadowColor: "#E84855", shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  actionPrimaryText:  { fontSize: 15, fontFamily: "Inter_600SemiBold", color: "#fff" },
  actionSecondary:    { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 14, paddingVertical: 14, shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  actionSecondaryText:{ fontSize: 15, fontFamily: "Inter_600SemiBold" },
  scroll:             { flex: 1 },
  section:            { marginBottom: 32 },
  sectionHeader:      { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 24, marginBottom: 6 },
  sectionTagline:     { fontSize: 12, fontFamily: "Inter_400Regular", fontStyle: "italic", paddingHorizontal: 24, marginBottom: 12, opacity: 0.6 },
  sectionTitle:       { fontSize: 18, fontFamily: "Inter_700Bold" },
  sectionCount:       { fontSize: 14, fontFamily: "Inter_400Regular" },
  horizontalList:     { paddingHorizontal: 24, gap: 12 },
  createdCard:        { width: 160, height: 210, borderRadius: 20, overflow: "hidden", shadowColor: "#000", shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  createdCardGrad:    { flex: 1, padding: 14 },
  createdCardTop:     { flexDirection: "row", gap: 6, justifyContent: "flex-end" },
  badgeChip:          { backgroundColor: "rgba(0,0,0,0.2)", borderRadius: 6, padding: 4 },
  createdCardBottom:  { flex: 1, justifyContent: "flex-end", gap: 4 },
  createdCardTitle:   { fontSize: 16, fontFamily: "Inter_700Bold", color: "#fff", lineHeight: 20 },
  createdCardMeta:    { fontSize: 11, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.7)" },
  lifecyclePill:      { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, marginTop: 6 },
  lifecycleLabel:     { fontSize: 10, fontFamily: "Inter_600SemiBold", letterSpacing: 0.6, textTransform: "uppercase" },
  receivedList:       { paddingHorizontal: 24, gap: 10 },
  receivedRow:        { flexDirection: "row", alignItems: "center", borderRadius: 16, overflow: "hidden", shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  receivedAccent:     { width: 52, alignSelf: "stretch", alignItems: "center", justifyContent: "center" },
  receivedInitials:   { fontSize: 15, fontFamily: "Inter_700Bold", color: "#fff" },
  receivedBody:       { flex: 1, paddingVertical: 14, paddingHorizontal: 12, gap: 3 },
  receivedTitle:      { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  receivedMeta:       { fontSize: 12, fontFamily: "Inter_400Regular" },
  receivedRight:      { paddingRight: 14 },
  statusBadge:        { flexDirection: "row", alignItems: "center", gap: 4 },
  statusText:         { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  emptyCard:          { marginHorizontal: 24, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.6)", padding: 24, alignItems: "center", gap: 12 },
  emptyText:          { fontSize: 14, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 20 },
  emptyAction:        { borderWidth: 1, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 8 },
  emptyActionText:    { fontSize: 14, fontFamily: "Inter_600SemiBold" },
});
