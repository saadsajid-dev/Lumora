import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useGetTour, useAddWaypoint, useDeleteWaypoint } from "@workspace/api-client-react";
import { getGetTourQueryKey } from "@workspace/api-client-react";
import type { Waypoint } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

import { useColors } from "@/hooks/useColors";
import TourMap from "@/components/TourMap";
import StoryBlockEditor, { type StoryBlockInput } from "@/components/StoryBlockEditor";

type MarkerCoord = { latitude: number; longitude: number };

const { height: SCREEN_HEIGHT } = Dimensions.get("window");

function generateId(): string {
  return `b_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export default function WaypointsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { tourId, tourCode } = useLocalSearchParams<{ tourId: string; tourCode: string }>();
  const id = parseInt(tourId ?? "0", 10);
  const queryClient = useQueryClient();

  const { data: tour, isLoading } = useGetTour(id, {
    query: { queryKey: getGetTourQueryKey(id), enabled: !!id },
  });

  const addWaypoint = useAddWaypoint();
  const deleteWaypoint = useDeleteWaypoint();

  const [initialRegion, setInitialRegion] = useState<{
    latitude: number;
    longitude: number;
    latitudeDelta: number;
    longitudeDelta: number;
  } | null>(null);

  const [pendingCoord, setPendingCoord] = useState<MarkerCoord | null>(null);
  const [waypointTitle, setWaypointTitle] = useState("");
  const [pendingBlocks, setPendingBlocks] = useState<StoryBlockInput[]>([]);
  const panelAnim = useRef(new Animated.Value(0)).current;
  const isPanelOpen = pendingCoord !== null;
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      (e) => setKeyboardHeight(e.endCoordinates.height)
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide",
      () => setKeyboardHeight(0)
    );
    return () => { showSub.remove(); hideSub.remove(); };
  }, []);

  useEffect(() => {
    if (Platform.OS === "web") return;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return;
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setInitialRegion({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      });
    })();
  }, []);

  useEffect(() => {
    Animated.spring(panelAnim, {
      toValue: isPanelOpen ? 1 : 0,
      useNativeDriver: true,
      damping: 20,
      stiffness: 150,
    }).start();
  }, [isPanelOpen]);

  function handleMapPress(coordinate: MarkerCoord) {
    Keyboard.dismiss();
    setPendingCoord(coordinate);
    setWaypointTitle("");
    setPendingBlocks([]);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }

  function handleCancelPanel() {
    setPendingCoord(null);
    setPendingBlocks([]);
    Keyboard.dismiss();
  }

  function handleAddWaypoint() {
    if (!pendingCoord || !waypointTitle.trim()) return;
    const orderIndex = (tour?.waypoints?.length ?? 0) + 1;
    addWaypoint.mutate(
      {
        id,
        data: {
          title: waypointTitle.trim(),
          latitude: pendingCoord.latitude,
          longitude: pendingCoord.longitude,
          orderIndex,
          ...(pendingBlocks.length > 0
            ? {
                storyBlocks: pendingBlocks.map((b) => ({
                  id: b.id,
                  type: b.type,
                  ...(b.text !== undefined ? { text: b.text } : {}),
                  ...(b.url !== undefined ? { url: b.url } : {}),
                })),
              }
            : {}),
        },
      },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetTourQueryKey(id) });
          setPendingCoord(null);
          setWaypointTitle("");
          setPendingBlocks([]);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        },
      }
    );
  }

  function handleDeleteWaypoint(wp: Waypoint) {
    Alert.alert("Remove stop?", `Remove "${wp.title}" from the memory?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => {
          deleteWaypoint.mutate(
            { id, waypointId: wp.id },
            { onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetTourQueryKey(id) }) }
          );
        },
      },
    ]);
  }

  const waypoints = tour?.waypoints ?? [];
  const canFinish = waypoints.length >= 2;

  const panelTranslate = panelAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [600, 0],
  });

  const paddingBottom = Platform.OS === "web" ? 34 : insets.bottom + 16;
  const panelMaxHeight = SCREEN_HEIGHT * 0.82;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {isLoading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
      ) : (
        <>
          <View style={styles.mapHint}>
            <Feather name="map-pin" size={14} color={colors.primary} />
            <Text style={[styles.hintText, { color: colors.mutedForeground }]}>
              Tap the map to pin a memory stop
            </Text>
          </View>

          <View style={styles.mapContainer}>
            <TourMap
              initialRegion={initialRegion}
              waypoints={waypoints}
              pendingCoord={pendingCoord}
              onPress={handleMapPress}
            />
          </View>

          <View style={[styles.bottomPanel, { backgroundColor: colors.background, paddingBottom }]}>
            {waypoints.length === 0 ? (
              <Text style={[styles.emptyHint, { color: colors.mutedForeground }]}>
                No stops yet — tap the map to pin your first memory.
              </Text>
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.waypointScroll}
                contentContainerStyle={styles.waypointScrollContent}
              >
                {waypoints.map((wp, i) => {
                  const blocks = (wp.storyBlocks as StoryBlockInput[] | null | undefined) ?? [];
                  const blockCount = blocks.length;
                  return (
                    <View
                      key={wp.id}
                      style={[styles.waypointChip, { backgroundColor: colors.card, borderColor: colors.border }]}
                    >
                      <View
                        style={[
                          styles.chipBadge,
                          {
                            backgroundColor:
                              i === 0 ? "#34C759"
                              : i === waypoints.length - 1 ? "#E84855"
                              : "#007AFF",
                          },
                        ]}
                      >
                        <Text style={styles.chipBadgeText}>{i + 1}</Text>
                      </View>
                      <Text style={[styles.chipTitle, { color: colors.foreground }]} numberOfLines={1}>
                        {wp.title}
                      </Text>
                      {blockCount > 0 && (
                        <Text style={[styles.chipCount, { color: colors.primary }]}>
                          {blockCount}
                        </Text>
                      )}
                      <TouchableOpacity
                        onPress={() => handleDeleteWaypoint(wp)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Feather name="x" size={16} color={colors.mutedForeground} />
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </ScrollView>
            )}

            <TouchableOpacity
              style={[
                styles.finishButton,
                { backgroundColor: canFinish ? colors.primary : colors.muted },
              ]}
              onPress={() =>
                router.push({ pathname: "/(tabs)/create/share", params: { tourCode } })
              }
              disabled={!canFinish}
              activeOpacity={0.85}
            >
              <Text style={[styles.finishText, { color: canFinish ? "#fff" : colors.mutedForeground }]}>
                {canFinish
                  ? "Share Memory"
                  : `Add ${2 - waypoints.length} more stop${waypoints.length === 1 ? "" : "s"}`}
              </Text>
              {canFinish && <Feather name="share-2" size={18} color="#fff" />}
            </TouchableOpacity>
          </View>
        </>
      )}

      {/* Story builder panel */}
      {isPanelOpen && (
        <Animated.View
          style={[
            styles.addPanel,
            {
              backgroundColor: colors.card,
              transform: [{ translateY: panelTranslate }],
              shadowColor: "#000",
              bottom: keyboardHeight,
              maxHeight: panelMaxHeight,
              paddingBottom: keyboardHeight > 0 ? 12 : paddingBottom + 8,
            },
          ]}
        >
          <View style={styles.panelHandle} />

          {/* Fixed: title */}
          <Text style={[styles.panelTitle, { color: colors.foreground }]}>New Stop</Text>
          <TextInput
            style={[
              styles.panelInput,
              { borderColor: colors.border, color: colors.foreground, backgroundColor: colors.background },
            ]}
            placeholder="Stop name (e.g. The Old Lighthouse)"
            placeholderTextColor={colors.mutedForeground}
            value={waypointTitle}
            onChangeText={setWaypointTitle}
            returnKeyType="done"
            maxLength={60}
            autoFocus
          />

          {/* Scrollable: story blocks */}
          <ScrollView
            style={styles.panelScroll}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
          >
            <StoryBlockEditor
              blocks={pendingBlocks}
              onAdd={(block) => setPendingBlocks((prev) => [...prev, block])}
              onUpdate={(blockId, changes) =>
                setPendingBlocks((prev) =>
                  prev.map((b) => (b.id === blockId ? { ...b, ...changes } : b))
                )
              }
              onRemove={(blockId) =>
                setPendingBlocks((prev) => prev.filter((b) => b.id !== blockId))
              }
              onMove={(blockId, direction) => {
                setPendingBlocks((prev) => {
                  const idx = prev.findIndex((b) => b.id === blockId);
                  if (idx < 0) return prev;
                  const swapIdx = direction === "up" ? idx - 1 : idx + 1;
                  if (swapIdx < 0 || swapIdx >= prev.length) return prev;
                  const arr = [...prev];
                  [arr[idx], arr[swapIdx]] = [arr[swapIdx], arr[idx]];
                  return arr;
                });
              }}
            />
            <View style={{ height: 8 }} />
          </ScrollView>

          {/* Fixed: actions */}
          <View style={styles.panelActions}>
            <TouchableOpacity
              style={[styles.panelCancel, { borderColor: colors.border }]}
              onPress={handleCancelPanel}
            >
              <Text style={[styles.panelCancelText, { color: colors.mutedForeground }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.panelConfirm,
                { backgroundColor: waypointTitle.trim() ? colors.primary : colors.muted },
              ]}
              onPress={handleAddWaypoint}
              disabled={!waypointTitle.trim() || addWaypoint.isPending}
            >
              {addWaypoint.isPending ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text
                  style={[
                    styles.panelConfirmText,
                    { color: waypointTitle.trim() ? "#fff" : colors.mutedForeground },
                  ]}
                >
                  Add Stop
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  mapHint: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  hintText: { fontSize: 13, fontFamily: "Inter_400Regular" },
  mapContainer: { flex: 1 },
  bottomPanel: {
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(0,0,0,0.1)",
  },
  emptyHint: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    paddingVertical: 8,
  },
  waypointScroll: { maxHeight: 60 },
  waypointScrollContent: { gap: 8, paddingHorizontal: 4 },
  waypointChip: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 6,
    maxWidth: 190,
  },
  chipBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  chipBadgeText: { fontSize: 11, fontFamily: "Inter_700Bold", color: "#fff" },
  chipTitle: { fontSize: 13, fontFamily: "Inter_500Medium", flex: 1 },
  chipCount: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  finishButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    paddingVertical: 14,
    gap: 8,
  },
  finishText: { fontSize: 16, fontFamily: "Inter_600SemiBold" },

  // Panel
  addPanel: {
    position: "absolute",
    left: 0,
    right: 0,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 12,
    shadowOpacity: 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -8 },
    elevation: 14,
    gap: 12,
  },
  panelHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#D0D0D0",
    alignSelf: "center",
    marginBottom: 4,
  },
  panelTitle: { fontSize: 18, fontFamily: "Inter_700Bold" },
  panelInput: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
  },
  panelScroll: { flexShrink: 1 },
  panelActions: { flexDirection: "row", gap: 10 },
  panelCancel: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    borderWidth: 1.5,
    paddingVertical: 13,
  },
  panelCancelText: { fontSize: 15, fontFamily: "Inter_500Medium" },
  panelConfirm: {
    flex: 2,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    paddingVertical: 13,
  },
  panelConfirmText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
});
