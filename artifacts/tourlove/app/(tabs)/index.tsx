/**
 * Memory Library — the heart of Lumora.
 * Cinematic dark design: each memory card breathes its lifecycle state
 * through color temperature rather than random gradients.
 */
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useRef } from "react";
import {
  ActivityIndicator,
  Animated,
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
import { getSenderPalette } from "@/constants/colors";
import {
  useGetLibraryCreated,
  useGetLibraryReceived,
} from "@workspace/api-client-react";
import { useAuth } from "@/context/AuthContext";
import {
  MemoryActionSheet,
  type MemoryActionSheetKind,
} from "@/components/MemoryActionSheet";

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

function initials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

type ReceiverState = "unopened" | "in_progress" | "completed";
function receiverState(item: { startedAt?: string | null; isCompleted: boolean }): ReceiverState {
  if (item.isCompleted) return "completed";
  if (item.startedAt) return "in_progress";
  return "unopened";
}

// Lifecycle state carries the emotional temperature of each memory
const LIFECYCLE = {
  draft: {
    label: "becoming",
    accent: "#E84855",
    accentFaint: "rgba(232,72,85,0.09)",
    accentBorder: "rgba(232,72,85,0.22)",
    gradColors: ["#1C0A0D", "#100507"] as [string, string],
    glowColor: "rgba(232,72,85,0.18)",
  },
  waiting: {
    label: "waiting",
    accent: "#FF9F1C",
    accentFaint: "rgba(255,159,28,0.09)",
    accentBorder: "rgba(255,159,28,0.22)",
    gradColors: ["#1C1000", "#100900"] as [string, string],
    glowColor: "rgba(255,159,28,0.18)",
  },
  begun: {
    label: "sealed",
    accent: "rgba(160,115,220,0.85)",
    accentFaint: "rgba(140,90,200,0.09)",
    accentBorder: "rgba(140,90,200,0.22)",
    gradColors: ["#100A1C", "#080510"] as [string, string],
    glowColor: "rgba(130,80,200,0.18)",
  },
} as const;

function CreatedCard({
  item,
  index,
  onLongPress,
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
  onLongPress: () => void;
}) {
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
      style={[
        styles.createdCard,
        {
          shadowColor: lc.accent,
          borderColor: lc.accentBorder,
        },
      ]}
      onPress={handleCardPress}
      onLongPress={onLongPress}
      delayLongPress={420}
      activeOpacity={0.82}
    >
      <LinearGradient
        colors={lc.gradColors}
        style={styles.createdCardGrad}
      >
        {/* Ambient glow overlay */}
        <View style={[styles.cardGlow, { backgroundColor: lc.glowColor }]} pointerEvents="none" />

        {/* Top row: state dot + optional music indicator */}
        <View style={styles.cardTop}>
          <View style={[styles.stateDot, { backgroundColor: lc.accent }]} />
          <Text style={[styles.stateLabel, { color: lc.accent }]}>{lc.label}</Text>
          {item.soundtrackUrl && (
            <View style={[styles.musicBadge, { backgroundColor: lc.accentFaint }]}>
              <Feather name="music" size={9} color={lc.accent} />
            </View>
          )}
        </View>

        {/* Memory title — emotional centrepiece */}
        <View style={styles.cardMiddle}>
          <Text style={styles.cardTitle} numberOfLines={3}>
            {item.title}
          </Text>
        </View>

        {/* Bottom meta */}
        <View style={styles.cardBottom}>
          <Text style={[styles.cardMeta, { color: `${lc.accent}80` }]}>
            {item.waypointCount} {item.waypointCount === 1 ? "moment" : "moments"}
          </Text>
          <Text style={styles.cardAge}>{timeAgo(item.createdAt)}</Text>
        </View>
      </LinearGradient>
    </TouchableOpacity>
  );
}

function ReceivedRow({
  item,
  onLongPress,
  isSpotlit,
}: {
  item: {
    id: number;
    tourId: number;
    tour: { id: number; code: string; title: string; creatorName: string; soundtrackUrl?: string | null; createdAt: string };
    isCompleted: boolean;
    receivedAt: string;
  };
  onLongPress: () => void;
  isSpotlit?: boolean;
}) {
  const pal = getSenderPalette(item.tour.creatorName);
  const spotlightAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!isSpotlit) return;
    Animated.sequence([
      Animated.timing(spotlightAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
      Animated.timing(spotlightAnim, { toValue: 0, duration: 2200, useNativeDriver: true }),
    ]).start();
  }, [isSpotlit]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <TouchableOpacity
      style={styles.receivedRow}
      onPress={() =>
        router.push({
          pathname: "/(tabs)/receive/reopen",
          params: { code: item.tour.code, title: item.tour.title },
        })
      }
      onLongPress={onLongPress}
      delayLongPress={420}
      activeOpacity={0.82}
    >
      <Animated.View
        style={[StyleSheet.absoluteFill, styles.spotlightGlow, { opacity: spotlightAnim }]}
        pointerEvents="none"
      />
      {/* Sender identity avatar — dark surface + accent glow ring + readable initials */}
      <View
        style={[
          styles.receivedAvatar,
          {
            backgroundColor: pal.surface,
            borderColor: pal.border,
            shadowColor: pal.shadow,
            shadowOffset: { width: 0, height: 0 },
            shadowOpacity: 1,
            shadowRadius: 8,
            elevation: 4,
          },
        ]}
      >
        <Text style={[styles.receivedInitials, { color: pal.text }]}>{initials(item.tour.creatorName)}</Text>
      </View>

      <View style={styles.receivedBody}>
        <Text style={styles.receivedTitle} numberOfLines={1}>{item.tour.title}</Text>
        <Text style={[styles.receivedMeta, { color: pal.accent }]}>
          {item.tour.creatorName}
          <Text style={styles.receivedMetaDim}> · {timeAgo(item.receivedAt)}</Text>
        </Text>
      </View>

      <View style={styles.receivedRight}>
        {item.isCompleted ? (
          <View style={[styles.statusBadge, { borderColor: `${pal.accent}30` }]}>
            <Feather name="check-circle" size={13} color={pal.accent} />
            <Text style={[styles.statusText, { color: pal.accent }]}>Done</Text>
          </View>
        ) : (
          <View style={[styles.statusBadge, { borderColor: `${pal.accent}30` }]}>
            <Feather name="compass" size={13} color={pal.accent} />
            <Text style={[styles.statusText, { color: pal.accent }]}>Begin</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
}

// ── InProgressRow ─────────────────────────────────────────────────────────────
// Visually alive card for journeys currently unfolding.
function InProgressRow({
  item,
  onLongPress,
  isSpotlit,
}: {
  item: {
    id: number;
    tourId: number;
    tour: { id: number; code: string; title: string; creatorName: string; soundtrackUrl?: string | null; createdAt: string };
    isCompleted: boolean;
    receivedAt: string;
    startedAt?: string | null;
  };
  onLongPress: () => void;
  isSpotlit?: boolean;
}) {
  const pal = getSenderPalette(item.tour.creatorName);
  const pulseAnim = useRef(new Animated.Value(0)).current;
  const spotlightAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1, duration: 1800, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 0, duration: 1800, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  useEffect(() => {
    if (!isSpotlit) return;
    Animated.sequence([
      Animated.timing(spotlightAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
      Animated.timing(spotlightAnim, { toValue: 0, duration: 2200, useNativeDriver: true }),
    ]).start();
  }, [isSpotlit]); // eslint-disable-line react-hooks/exhaustive-deps

  const borderOpacity = pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0.28, 0.62] });
  const glowOpacity = pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0.06, 0.16] });

  return (
    <TouchableOpacity
      onPress={() =>
        router.push({
          pathname: "/(tabs)/receive/reopen",
          params: { code: item.tour.code, title: item.tour.title },
        })
      }
      onLongPress={onLongPress}
      delayLongPress={420}
      activeOpacity={0.82}
    >
      <Animated.View
        style={[
          styles.inProgressRow,
          { borderColor: pal.border },
          { opacity: 1 },
        ]}
      >
        <Animated.View
          style={[StyleSheet.absoluteFill, { backgroundColor: pal.surface, borderRadius: 14, opacity: glowOpacity }]}
          pointerEvents="none"
        />
        <Animated.View
          style={[StyleSheet.absoluteFill, styles.spotlightGlow, { opacity: spotlightAnim }]}
          pointerEvents="none"
        />

        {/* Sender avatar */}
        <View style={[styles.receivedAvatar, { backgroundColor: pal.surface, borderColor: pal.border }]}>
          <Text style={[styles.receivedInitials, { color: pal.text }]}>{initials(item.tour.creatorName)}</Text>
        </View>

        <View style={styles.receivedBody}>
          <Text style={styles.receivedTitle} numberOfLines={1}>{item.tour.title}</Text>
          <Text style={[styles.receivedMeta, { color: pal.accent }]}>
            {item.tour.creatorName}
            <Text style={styles.receivedMetaDim}> · in progress</Text>
          </Text>
        </View>

        <Animated.View style={[styles.inProgressBadge, { borderColor: pal.border, opacity: borderOpacity }]}>
          <Feather name="compass" size={11} color={pal.accent} />
          <Text style={[styles.inProgressBadgeText, { color: pal.accent }]}>Unfolding</Text>
        </Animated.View>
      </Animated.View>
    </TouchableOpacity>
  );
}

type SheetState = {
  kind: MemoryActionSheetKind;
  tourId: number;
  receivedTourId?: number;
  tourTitle: string;
  tourCode?: string;
};

export default function LibraryScreen() {
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const { spotlight } = useLocalSearchParams<{ spotlight?: string }>();
  const spotlitId = spotlight ? Number(spotlight) : null;

  const { data: created, isLoading: loadingCreated, refetch: refetchCreated } = useGetLibraryCreated();
  const { data: received, isLoading: loadingReceived, refetch: refetchReceived } = useGetLibraryReceived();

  const [sheet, setSheet] = React.useState<SheetState | null>(null);

  const refreshing = loadingCreated || loadingReceived;
  const onRefresh = useCallback(() => { refetchCreated(); refetchReceived(); }, [refetchCreated, refetchReceived]);

  function openCreatedSheet(item: NonNullable<typeof created>[number]) {
    const lifecycleKey = item.isLocked ? "begun" : item.isPublished ? "waiting" : "draft";
    const kindMap: Record<typeof lifecycleKey, MemoryActionSheetKind> = {
      draft: "creator-draft",
      waiting: "creator-waiting",
      begun: "creator-begun",
    };
    setSheet({
      kind: kindMap[lifecycleKey],
      tourId: item.id,
      tourTitle: item.title,
      tourCode: item.code,
    });
  }

  function openReceivedSheet(item: NonNullable<typeof received>[number]) {
    const state = receiverState(item);
    const kindMap: Record<ReceiverState, MemoryActionSheetKind> = {
      unopened: "receiver-unopened",
      in_progress: "receiver-in-progress",
      completed: "receiver-completed",
    };
    setSheet({
      kind: kindMap[state],
      tourId: item.tourId,
      receivedTourId: item.id,
      tourTitle: item.tour.title,
      tourCode: item.tour.code,
    });
  }

  function handleActionComplete() {
    refetchCreated();
    refetchReceived();
  }

  const pt = Platform.OS === "web" ? 56 : insets.top + 16;
  const pb = Platform.OS === "web" ? 40 : insets.bottom + 24;

  return (
    <View style={styles.root}>
      {/* Cinematic dark background */}
      <LinearGradient
        colors={["#0D0810", "#0A060C", "#080408"]}
        locations={[0, 0.5, 1]}
        style={StyleSheet.absoluteFill}
      />

      {/* Ambient atmosphere glows */}
      <View style={[styles.ambientLeft, { top: pt - 20 }]} pointerEvents="none" />
      <View style={[styles.ambientRight, { top: pt + 60 }]} pointerEvents="none" />

      {/* Header */}
      <View style={[styles.header, { paddingTop: pt }]}>
        <View style={styles.headerLeft}>
          <Text style={styles.wordmark}>lumora</Text>
          <Text style={styles.headerName}>{user?.displayName ?? "…"}</Text>
        </View>
        <TouchableOpacity
          onPress={() => logout().then(() => router.replace("/(auth)/welcome"))}
          style={styles.logoutBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Feather name="log-out" size={16} color="rgba(255,255,255,0.22)" />
        </TouchableOpacity>
      </View>

      {/* Quick action CTAs */}
      <View style={styles.ctaRow}>
        <TouchableOpacity
          style={styles.ctaPrimary}
          onPress={() => router.push("/(tabs)/create")}
          activeOpacity={0.85}
        >
          <Feather name="plus" size={16} color="#fff" />
          <Text style={styles.ctaPrimaryText}>Craft a memory</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.ctaSecondary}
          onPress={() => router.push("/(tabs)/receive")}
          activeOpacity={0.82}
        >
          <Feather name="compass" size={15} color="rgba(255,255,255,0.6)" />
          <Text style={styles.ctaSecondaryText}>Enter a code</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: pb }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="rgba(232,72,85,0.5)"
          />
        }
      >
        {/* ── My Memories ── */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionAccent} />
            <Text style={styles.sectionTitle}>My Memories</Text>
            {(created?.length ?? 0) > 0 && (
              <View style={styles.sectionCountBadge}>
                <Text style={styles.sectionCount}>{created!.length}</Text>
              </View>
            )}
          </View>

          {(created?.length ?? 0) > 0 && (
            <Text style={styles.sectionTagline}>
              {created!.length === 1
                ? "One journey lives here."
                : `${created!.length} journeys live here.`}
            </Text>
          )}

          {loadingCreated ? (
            <ActivityIndicator color="rgba(232,72,85,0.4)" style={{ marginLeft: 24, marginTop: 8 }} />
          ) : (created?.length ?? 0) === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyGlyph}>✦</Text>
              <Text style={styles.emptyText}>
                Your first memory is waiting{"\n"}to be made.
              </Text>
              <TouchableOpacity
                onPress={() => router.push("/(tabs)/create")}
                style={styles.emptyAction}
                activeOpacity={0.82}
              >
                <Text style={styles.emptyActionText}>Craft one now</Text>
                <Feather name="arrow-right" size={13} color="#E84855" />
              </TouchableOpacity>
            </View>
          ) : (
            <FlatList
              data={created}
              keyExtractor={(item) => String(item.id)}
              renderItem={({ item, index: i }) => (
                <CreatedCard
                  item={item}
                  index={i}
                  onLongPress={() => openCreatedSheet(item)}
                />
              )}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalList}
            />
          )}
        </View>

        {/* ── Received Journeys ── */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionAccent, { backgroundColor: "rgba(255,159,28,0.5)" }]} />
            <Text style={styles.sectionTitle}>Received Journeys</Text>
            {(received?.length ?? 0) > 0 && (
              <View style={[styles.sectionCountBadge, { backgroundColor: "rgba(255,159,28,0.08)" }]}>
                <Text style={[styles.sectionCount, { color: "rgba(255,159,28,0.7)" }]}>{received!.length}</Text>
              </View>
            )}
          </View>

          {loadingReceived ? (
            <ActivityIndicator color="rgba(255,159,28,0.4)" style={{ marginLeft: 24, marginTop: 8 }} />
          ) : (received?.length ?? 0) === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyGlyph}>✦</Text>
              <Text style={styles.emptyText}>
                A journey made for you{"\n"}is out there somewhere.
              </Text>
              <TouchableOpacity
                onPress={() => router.push("/(tabs)/receive")}
                style={[styles.emptyAction, { borderColor: "rgba(255,159,28,0.25)" }]}
                activeOpacity={0.82}
              >
                <Text style={[styles.emptyActionText, { color: "#FF9F1C" }]}>Enter a code</Text>
                <Feather name="arrow-right" size={13} color="#FF9F1C" />
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.receivedList}>
              {/* ── Continue Your Journey (in-progress) ─────────────────── */}
              {received!.filter((i) => receiverState(i) === "in_progress").length > 0 && (
                <>
                  <View style={styles.subHeader}>
                    <View style={[styles.subHeaderDot, { backgroundColor: "rgba(255,159,28,0.7)" }]} />
                    <Text style={[styles.subHeaderLabel, { color: "rgba(255,159,28,0.72)" }]}>
                      Continue Your Journey
                    </Text>
                  </View>
                  {received!.filter((i) => receiverState(i) === "in_progress").map((item) => (
                    <InProgressRow
                      key={item.id}
                      item={item}
                      onLongPress={() => openReceivedSheet(item)}
                      isSpotlit={item.id === spotlitId}
                    />
                  ))}
                </>
              )}

              {/* ── Waiting For You (unopened) ───────────────────────────── */}
              {received!.filter((i) => receiverState(i) === "unopened").length > 0 && (
                <>
                  <View style={styles.subHeader}>
                    <View style={[styles.subHeaderDot, { backgroundColor: "rgba(180,150,240,0.65)" }]} />
                    <Text style={[styles.subHeaderLabel, { color: "rgba(180,150,240,0.65)" }]}>
                      Waiting For You
                    </Text>
                  </View>
                  {received!.filter((i) => receiverState(i) === "unopened").map((item) => (
                    <ReceivedRow
                      key={item.id}
                      item={item}
                      onLongPress={() => openReceivedSheet(item)}
                      isSpotlit={item.id === spotlitId}
                    />
                  ))}
                </>
              )}

              {/* ── Memories You've Lived (completed) ───────────────────── */}
              {received!.filter((i) => receiverState(i) === "completed").length > 0 && (
                <>
                  <View style={styles.subHeader}>
                    <View style={[styles.subHeaderDot, { backgroundColor: "rgba(255,255,255,0.22)" }]} />
                    <Text style={[styles.subHeaderLabel, { color: "rgba(255,255,255,0.32)" }]}>
                      Memories You've Lived
                    </Text>
                  </View>
                  {received!.filter((i) => receiverState(i) === "completed").map((item) => (
                    <ReceivedRow
                      key={item.id}
                      item={item}
                      onLongPress={() => openReceivedSheet(item)}
                      isSpotlit={item.id === spotlitId}
                    />
                  ))}
                </>
              )}
            </View>
          )}
        </View>
      </ScrollView>

      {sheet && (
        <MemoryActionSheet
          visible={sheet !== null}
          onClose={() => setSheet(null)}
          kind={sheet.kind}
          tourId={sheet.tourId}
          receivedTourId={sheet.receivedTourId}
          tourTitle={sheet.tourTitle}
          tourCode={sheet.tourCode}
          onActionComplete={handleActionComplete}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },

  // Ambient atmosphere
  ambientLeft: {
    position: "absolute",
    left: -60,
    width: 220,
    height: 160,
    borderRadius: 110,
    backgroundColor: "rgba(232,72,85,0.07)",
    transform: [{ scaleY: 0.7 }],
  },
  ambientRight: {
    position: "absolute",
    right: -40,
    width: 180,
    height: 130,
    borderRadius: 90,
    backgroundColor: "rgba(255,159,28,0.06)",
    transform: [{ scaleY: 0.7 }],
  },

  // Header
  header: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    paddingHorizontal: 24,
    paddingBottom: 20,
  },
  headerLeft: { gap: 2 },
  wordmark: {
    fontFamily: "Caveat_600SemiBold",
    fontSize: 28,
    color: "rgba(255,255,255,0.88)",
    letterSpacing: -0.5,
  },
  headerName: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.28)",
  },
  logoutBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.05)",
    alignItems: "center",
    justifyContent: "center",
  },

  // CTA row
  ctaRow: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 24,
    marginBottom: 32,
  },
  ctaPrimary: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#E84855",
    borderRadius: 14,
    paddingVertical: 14,
    shadowColor: "#E84855",
    shadowOpacity: 0.28,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 5,
  },
  ctaPrimaryText: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#fff" },
  ctaSecondary: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderRadius: 14,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.09)",
  },
  ctaSecondaryText: { fontSize: 14, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.55)" },

  scroll: { flex: 1 },

  // Sections
  section: { marginBottom: 36 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 24,
    marginBottom: 6,
  },
  sectionAccent: {
    width: 3,
    height: 14,
    borderRadius: 2,
    backgroundColor: "rgba(232,72,85,0.5)",
  },
  sectionTitle: {
    fontSize: 17,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.82)",
    flex: 1,
  },
  sectionCountBadge: {
    backgroundColor: "rgba(232,72,85,0.08)",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  sectionCount: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    color: "rgba(232,72,85,0.7)",
  },
  sectionTagline: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    fontStyle: "italic",
    color: "rgba(255,255,255,0.22)",
    paddingHorizontal: 24,
    marginBottom: 14,
  },

  // Memory cards (horizontal)
  horizontalList: { paddingHorizontal: 24, gap: 12 },
  createdCard: {
    width: 165,
    height: 220,
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: 1,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  createdCardGrad: { flex: 1, padding: 16 },
  cardGlow: {
    position: "absolute",
    top: -30,
    left: -30,
    width: 130,
    height: 130,
    borderRadius: 65,
    transform: [{ scaleY: 0.7 }],
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 2,
  },
  stateDot: { width: 5, height: 5, borderRadius: 3 },
  stateLabel: {
    fontSize: 10,
    fontFamily: "Inter_500Medium",
    letterSpacing: 0.8,
    flex: 1,
  },
  musicBadge: {
    width: 20,
    height: 20,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  cardMiddle: { flex: 1, justifyContent: "center" },
  cardTitle: {
    fontFamily: "Caveat_600SemiBold",
    fontSize: 22,
    color: "rgba(255,255,255,0.88)",
    lineHeight: 27,
    letterSpacing: -0.3,
  },
  cardBottom: { gap: 2 },
  cardMeta: { fontSize: 11, fontFamily: "Inter_500Medium" },
  cardAge: { fontSize: 10, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.22)" },

  // Received rows
  receivedList: { paddingHorizontal: 24, gap: 8 },
  receivedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "rgba(255,255,255,0.04)",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.07)",
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  receivedAvatar: {
    width: 40,
    height: 40,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  receivedInitials: { fontSize: 14, fontFamily: "Inter_700Bold" },
  receivedBody: { flex: 1, gap: 3 },
  receivedTitle: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.78)",
  },
  receivedMeta: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
  },
  receivedMetaDim: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.32)",
  },
  receivedRight: {},
  statusBadge: { flexDirection: "row", alignItems: "center", gap: 4 },
  statusText: { fontSize: 12, fontFamily: "Inter_500Medium" },

  // Received subsection labels
  subHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: 8,
    marginBottom: 4,
    paddingHorizontal: 4,
  },
  subHeaderDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  subHeaderLabel: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },

  // Spotlight glow — coral flash that fades when navigating from receive screen
  spotlightGlow: {
    borderRadius: 14,
    backgroundColor: "rgba(232,72,85,0.22)",
  },

  // In-progress row
  inProgressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 13,
    paddingHorizontal: 14,
    overflow: "hidden",
  },
  inProgressBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  inProgressBadgeText: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
  },

  // Empty states
  emptyState: {
    alignItems: "center",
    paddingVertical: 28,
    paddingHorizontal: 24,
    gap: 10,
  },
  emptyGlyph: {
    fontSize: 28,
    color: "rgba(255,255,255,0.1)",
  },
  emptyText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.28)",
    textAlign: "center",
    lineHeight: 21,
  },
  emptyAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: "rgba(232,72,85,0.25)",
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 9,
    marginTop: 4,
  },
  emptyActionText: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: "#E84855",
  },
});
