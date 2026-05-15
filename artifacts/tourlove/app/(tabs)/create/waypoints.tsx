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

type FlyToRegion = {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
};

type NominatimResult = {
  place_id: number;
  display_name: string;
  name: string;
  lat: string;
  lon: string;
  type: string;
};

const { height: SCREEN_HEIGHT } = Dimensions.get("window");

function generateId(): string {
  return `b_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function parsePlaceName(result: NominatimResult): { primary: string; secondary: string } {
  const parts = result.display_name.split(", ");
  const primary =
    result.name && result.name.length > 0 && result.name !== result.display_name
      ? result.name
      : parts[0];
  const secondary = parts.slice(1, 3).join(", ");
  return { primary, secondary };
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

  const [initialRegion, setInitialRegion] = useState<FlyToRegion | null>(null);
  const [flyTo, setFlyTo] = useState<FlyToRegion | null>(null);

  const [pendingCoord, setPendingCoord] = useState<MarkerCoord | null>(null);
  const [waypointTitle, setWaypointTitle] = useState("");
  const [pendingBlocks, setPendingBlocks] = useState<StoryBlockInput[]>([]);
  const panelAnim = useRef(new Animated.Value(0)).current;
  const isPanelOpen = pendingCoord !== null;
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  // ─── Search state ─────────────────────────────────────────────────────────
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<NominatimResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchedPlace, setSearchedPlace] = useState<{
    name: string;
    latitude: number;
    longitude: number;
  } | null>(null);
  const searchDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchInputRef = useRef<TextInput>(null);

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
      const region = {
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      };
      setInitialRegion(region);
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

  // ─── Search logic ─────────────────────────────────────────────────────────
  async function fetchSearchResults(q: string) {
    if (q.trim().length < 2) { setSearchResults([]); return; }
    setIsSearching(true);
    try {
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=5&addressdetails=0`;
      const res = await fetch(url, {
        headers: { "User-Agent": "Lumora/1.0", "Accept-Language": "en" },
      });
      const data: NominatimResult[] = await res.json();
      setSearchResults(data);
    } catch {
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  }

  function handleSearchChange(text: string) {
    setSearchQuery(text);
    if (searchDebounce.current) clearTimeout(searchDebounce.current);
    if (text.trim().length < 2) { setSearchResults([]); return; }
    searchDebounce.current = setTimeout(() => fetchSearchResults(text), 380);
  }

  function clearSearch() {
    setSearchQuery("");
    setSearchResults([]);
    setSearchedPlace(null);
    searchInputRef.current?.blur();
  }

  function handleSelectResult(result: NominatimResult) {
    const lat = parseFloat(result.lat);
    const lng = parseFloat(result.lon);
    const { primary } = parsePlaceName(result);

    setSearchQuery("");
    setSearchResults([]);
    Keyboard.dismiss();

    setFlyTo({ latitude: lat, longitude: lng, latitudeDelta: 0.008, longitudeDelta: 0.008 });
    setSearchedPlace({ name: primary, latitude: lat, longitude: lng });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }

  function handlePinSearchedPlace() {
    if (!searchedPlace) return;
    const name = searchedPlace.name;
    setPendingCoord({ latitude: searchedPlace.latitude, longitude: searchedPlace.longitude });
    setWaypointTitle(name);
    setPendingBlocks([]);
    setSearchedPlace(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }

  // ─── Map interactions ────────────────────────────────────────────────────
  function handleMapPress(coordinate: MarkerCoord) {
    Keyboard.dismiss();
    setSearchQuery("");
    setSearchResults([]);
    setSearchedPlace(null);
    setPendingCoord(coordinate);
    setWaypointTitle("");
    setPendingBlocks([]);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }

  function handleCancelPanel() {
    setPendingCoord(null);
    setPendingBlocks([]);
    setWaypointTitle("");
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
          {/* ── Map + search overlay ── */}
          <View style={styles.mapContainer}>
            <TourMap
              initialRegion={initialRegion}
              waypoints={waypoints}
              pendingCoord={pendingCoord}
              onPress={handleMapPress}
              flyTo={flyTo}
            />

            {/* Search bar (floats over map) */}
            <View style={[styles.searchOverlay, { top: insets.top > 0 ? 12 : 16 }]}>
              {/* Input card */}
              <View style={[styles.searchCard, { backgroundColor: colors.card, shadowColor: "#000" }]}>
                <Feather
                  name="search"
                  size={17}
                  color={searchQuery ? colors.primary : colors.mutedForeground}
                />
                <TextInput
                  ref={searchInputRef}
                  style={[styles.searchInput, { color: colors.foreground }]}
                  placeholder="Search places, landmarks, cafes…"
                  placeholderTextColor={colors.mutedForeground}
                  value={searchQuery}
                  onChangeText={handleSearchChange}
                  returnKeyType="search"
                  onSubmitEditing={() => fetchSearchResults(searchQuery)}
                  autoCorrect={false}
                  autoCapitalize="none"
                />
                {isSearching ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : searchQuery.length > 0 ? (
                  <TouchableOpacity onPress={clearSearch} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                    <Feather name="x-circle" size={17} color={colors.mutedForeground} />
                  </TouchableOpacity>
                ) : null}
              </View>

              {/* Results dropdown */}
              {searchResults.length > 0 && (
                <View
                  style={[
                    styles.resultsCard,
                    { backgroundColor: colors.card, shadowColor: "#000" },
                  ]}
                >
                  {searchResults.map((result, idx) => {
                    const { primary, secondary } = parsePlaceName(result);
                    return (
                      <TouchableOpacity
                        key={result.place_id}
                        style={[
                          styles.resultRow,
                          idx < searchResults.length - 1 && {
                            borderBottomWidth: StyleSheet.hairlineWidth,
                            borderBottomColor: colors.border,
                          },
                        ]}
                        onPress={() => handleSelectResult(result)}
                        activeOpacity={0.7}
                      >
                        <View style={[styles.resultIcon, { backgroundColor: "#FFF0EE" }]}>
                          <Feather name="map-pin" size={13} color={colors.primary} />
                        </View>
                        <View style={styles.resultTextGroup}>
                          <Text
                            style={[styles.resultPrimary, { color: colors.foreground }]}
                            numberOfLines={1}
                          >
                            {primary}
                          </Text>
                          {secondary ? (
                            <Text
                              style={[styles.resultSecondary, { color: colors.mutedForeground }]}
                              numberOfLines={1}
                            >
                              {secondary}
                            </Text>
                          ) : null}
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>

            {/* Selected place banner (floats over bottom of map) */}
            {searchedPlace && !isPanelOpen && (
              <View style={[styles.selectedBanner, { backgroundColor: colors.card, shadowColor: "#000" }]}>
                <View style={[styles.selectedIconWrap, { backgroundColor: "#FFF0EE" }]}>
                  <Feather name="map-pin" size={16} color={colors.primary} />
                </View>
                <Text
                  style={[styles.selectedName, { color: colors.foreground }]}
                  numberOfLines={1}
                >
                  {searchedPlace.name}
                </Text>
                <TouchableOpacity
                  style={[styles.pinHereBtn, { backgroundColor: colors.primary }]}
                  onPress={handlePinSearchedPlace}
                  activeOpacity={0.85}
                >
                  <Text style={styles.pinHereText}>Pin Here</Text>
                  <Feather name="arrow-right" size={14} color="#fff" />
                </TouchableOpacity>
              </View>
            )}

            {/* Tap hint (only when no search banner) */}
            {!searchedPlace && (
              <View style={styles.tapHint}>
                <View style={[styles.tapHintPill, { backgroundColor: "rgba(0,0,0,0.52)" }]}>
                  <Feather name="map-pin" size={12} color="rgba(255,255,255,0.85)" />
                  <Text style={styles.tapHintText}>Tap the map to pin a stop</Text>
                </View>
              </View>
            )}
          </View>

          {/* ── Bottom strip ── */}
          <View style={[styles.bottomPanel, { backgroundColor: colors.background, paddingBottom, borderTopColor: colors.border }]}>
            {waypoints.length === 0 ? (
              <Text style={[styles.emptyHint, { color: colors.mutedForeground }]}>
                No stops yet — search or tap the map to pin your first memory.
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
                      {blocks.length > 0 && (
                        <Text style={[styles.chipCount, { color: colors.primary }]}>
                          {blocks.length}
                        </Text>
                      )}
                      <TouchableOpacity
                        onPress={() => handleDeleteWaypoint(wp)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Feather name="x" size={15} color={colors.mutedForeground} />
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </ScrollView>
            )}

            <TouchableOpacity
              style={[
                styles.finishButton,
                { backgroundColor: canFinish ? colors.primary : colors.muted, shadowColor: colors.primary },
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

      {/* ── Story builder panel ── */}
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

  // Map + overlays
  mapContainer: { flex: 1, position: "relative" },

  // Search overlay (absolute, floats over map)
  searchOverlay: {
    position: "absolute",
    left: 12,
    right: 12,
    zIndex: 10,
    gap: 6,
  },
  searchCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    paddingVertical: 0,
  },
  resultsCard: {
    borderRadius: 16,
    overflow: "hidden",
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  resultIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  resultTextGroup: { flex: 1, gap: 1 },
  resultPrimary: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  resultSecondary: { fontSize: 12, fontFamily: "Inter_400Regular" },

  // Selected place banner (bottom of map)
  selectedBanner: {
    position: "absolute",
    bottom: 12,
    left: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
    zIndex: 10,
  },
  selectedIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  selectedName: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  pinHereBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  pinHereText: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: "#fff" },

  // Tap hint pill (centered at bottom of map)
  tapHint: {
    position: "absolute",
    bottom: 12,
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 5,
    pointerEvents: "none",
  },
  tapHintPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  tapHintText: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.85)",
  },

  // Bottom panel
  bottomPanel: {
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  emptyHint: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    paddingVertical: 6,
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
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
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
    zIndex: 20,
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
