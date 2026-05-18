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
import {
  useGetTour,
  useAddWaypoint,
  useDeleteWaypoint,
  useUpdateWaypoint,
  useUpdateTour,
  useIncrementTourEdit,
  getGetTourQueryKey,
} from "@workspace/api-client-react";
import type { Waypoint } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

import { useColors } from "@/hooks/useColors";
import TourMap from "@/components/TourMap";
import StoryBlockEditor, { type StoryBlockInput, type StoryBlockType } from "@/components/StoryBlockEditor";
import { SoundtrackSelector } from "@/components/SoundtrackSelector";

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
const STOP_ROW_HEIGHT = 82;
const MAX_STOPS = 2; // temporary cap while unlimited-stop native rendering is stabilised
const MAX_VISIBLE_STOPS = 3.5; // show partial 4th to hint scrollability

function parsePlaceName(result: NominatimResult): { primary: string; secondary: string } {
  const parts = result.display_name.split(", ");
  const primary =
    result.name && result.name.length > 0 && result.name !== result.display_name
      ? result.name
      : parts[0];
  const secondary = parts.slice(1, 3).join(", ");
  return { primary, secondary };
}

function stopColor(index: number, total: number): string {
  if (total === 1) return "#E84855";
  if (index === 0) return "#34C759";
  if (index === total - 1) return "#E84855";
  return "#007AFF";
}

export default function WaypointsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { tourId, tourCode, isEditMode: isEditModeParam, returnToWaiting } =
    useLocalSearchParams<{ tourId: string; tourCode: string; isEditMode?: string; returnToWaiting?: string }>();
  const id = parseInt(tourId ?? "0", 10);
  const isEditMode = isEditModeParam === "true";
  const queryClient = useQueryClient();

  const { data: tour, isLoading } = useGetTour(id, {
    query: { queryKey: getGetTourQueryKey(id), enabled: !!id },
  });

  const addWaypoint = useAddWaypoint();
  const deleteWaypoint = useDeleteWaypoint();
  const updateWaypoint = useUpdateWaypoint();
  const incrementEdit = useIncrementTourEdit();
  const updateTour = useUpdateTour();

  const [initialRegion, setInitialRegion] = useState<FlyToRegion | null>(null);
  const [flyTo, setFlyTo] = useState<FlyToRegion | null>(null);

  const [pendingCoord, setPendingCoord] = useState<MarkerCoord | null>(null);
  const [waypointTitle, setWaypointTitle] = useState("");
  const [pendingBlocks, setPendingBlocks] = useState<StoryBlockInput[]>([]);

  // ── Edit existing stop state ──────────────────────────────────────────────
  const [editingWaypoint, setEditingWaypoint] = useState<Waypoint | null>(null);
  const [editWaypointTitle, setEditWaypointTitle] = useState("");
  const [editWaypointBlocks, setEditWaypointBlocks] = useState<StoryBlockInput[]>([]);

  // ── Memory info editing state ─────────────────────────────────────────────
  const [isMemoryInfoEditing, setIsMemoryInfoEditing] = useState(false);
  const [editTourTitle, setEditTourTitle] = useState("");
  const [editCreatorName, setEditCreatorName] = useState("");

  const panelAnim = useRef(new Animated.Value(0)).current;
  const saveIndicatorOpacity = useRef(new Animated.Value(0)).current;
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isPanelOpen = pendingCoord !== null || editingWaypoint !== null;
  const isEditStopMode = editingWaypoint !== null;
  const currentPanelTitle = isEditStopMode ? editWaypointTitle : waypointTitle;
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const panelTitleInputRef = useRef<TextInput>(null);

  // ─── Location + search state ───────────────────────────────────────────────
  const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [pendingLocationRef, setPendingLocationRef] = useState("");
  const [editWaypointLocationRef, setEditWaypointLocationRef] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<NominatimResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchedPlace, setSearchedPlace] = useState<{
    name: string;
    locationRef: string;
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
      setUserLocation({ latitude: loc.coords.latitude, longitude: loc.coords.longitude });
      setFlyTo(region);
    })();
  }, []);

  useEffect(() => {
    Animated.spring(panelAnim, {
      toValue: isPanelOpen ? 1 : 0,
      useNativeDriver: true,
      damping: 20,
      stiffness: 150,
    }).start();
    if (isPanelOpen && !isEditStopMode) {
      const t = setTimeout(() => panelTitleInputRef.current?.focus(), 120);
      return () => clearTimeout(t);
    } else {
      panelTitleInputRef.current?.blur();
    }
  }, [isPanelOpen]);

  // ─── Search logic ──────────────────────────────────────────────────────────
  async function fetchSearchResults(q: string) {
    if (q.trim().length < 2) { setSearchResults([]); return; }
    setIsSearching(true);
    try {
      const bias = userLocation
        ? `&viewbox=${userLocation.longitude - 0.5},${userLocation.latitude + 0.5},${userLocation.longitude + 0.5},${userLocation.latitude - 0.5}&bounded=0`
        : "";
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=6&addressdetails=0${bias}`;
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
    setSearchedPlace({ name: primary, locationRef: primary, latitude: lat, longitude: lng });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }

  function handlePinSearchedPlace() {
    if (!searchedPlace) return;
    if (waypoints.length >= MAX_STOPS) return;
    setPendingCoord({ latitude: searchedPlace.latitude, longitude: searchedPlace.longitude });
    setWaypointTitle(searchedPlace.name);
    setPendingLocationRef(searchedPlace.locationRef);
    setPendingBlocks([]);
    setSearchedPlace(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }

  async function handleLocateMe() {
    if (Platform.OS === "web") return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const region = {
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      };
      setUserLocation({ latitude: loc.coords.latitude, longitude: loc.coords.longitude });
      setFlyTo({ ...region });
    } catch {
      if (userLocation) {
        setFlyTo({ latitude: userLocation.latitude, longitude: userLocation.longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 });
      }
    }
  }

  function focusSearch() {
    searchInputRef.current?.focus();
  }

  // ─── Map interactions ──────────────────────────────────────────────────────
  function handleMapPress(coordinate: MarkerCoord) {
    if (waypoints.length >= MAX_STOPS) return;
    Keyboard.dismiss();
    setSearchQuery("");
    setSearchResults([]);
    setSearchedPlace(null);
    setPendingCoord(coordinate);
    setWaypointTitle("");
    setPendingLocationRef("");
    setPendingBlocks([]);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }

  function handleCancelPanel() {
    setPendingCoord(null);
    setPendingBlocks([]);
    setWaypointTitle("");
    setPendingLocationRef("");
    setEditingWaypoint(null);
    setEditWaypointTitle("");
    setEditWaypointLocationRef("");
    setEditWaypointBlocks([]);
    Keyboard.dismiss();
  }

  // ─── Waypoint CRUD ─────────────────────────────────────────────────────────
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
          ...(pendingLocationRef.trim() ? { locationRef: pendingLocationRef.trim() } : {}),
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
          setPendingLocationRef("");
          setPendingBlocks([]);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          flashSaved();
        },
      }
    );
  }

  function handleDeleteWaypoint(wp: Waypoint) {
    Alert.alert("Remove stop?", `Remove "${wp.title}" from the journey?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => {
          deleteWaypoint.mutate(
            { id, waypointId: wp.id },
            {
              onSuccess: () => {
                queryClient.invalidateQueries({ queryKey: getGetTourQueryKey(id) });
                flashSaved();
              },
            }
          );
        },
      },
    ]);
  }

  function handleReorderWaypoint(wp: Waypoint, direction: "up" | "down") {
    const idx = waypoints.findIndex((w) => w.id === wp.id);
    if (idx < 0) return;
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= waypoints.length) return;

    const swapWp = waypoints[swapIdx];
    const oi1 = wp.orderIndex;
    const oi2 = swapWp.orderIndex;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    // Swap orderIndex values for both waypoints
    updateWaypoint.mutate(
      { id, waypointId: wp.id, data: { orderIndex: oi2 } },
      {
        onSuccess: () => {
          updateWaypoint.mutate(
            { id, waypointId: swapWp.id, data: { orderIndex: oi1 } },
            {
              onSuccess: () => {
                queryClient.invalidateQueries({ queryKey: getGetTourQueryKey(id) });
                flashSaved();
              },
            }
          );
        },
      }
    );
  }

  // ─── Edit stop handlers ────────────────────────────────────────────────────
  function handleOpenEditStop(wp: Waypoint) {
    const existing = (wp.storyBlocks as StoryBlockInput[] | null | undefined) ?? [];
    setEditingWaypoint(wp);
    setEditWaypointTitle(wp.title);
    setEditWaypointLocationRef(wp.locationRef ?? "");
    setEditWaypointBlocks(
      existing.map((b) => ({
        id: b.id,
        type: b.type as StoryBlockType,
        text: b.text,
        url: b.url,
      }))
    );
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }

  function handleSaveEditStop() {
    if (!editingWaypoint || !editWaypointTitle.trim()) return;
    updateWaypoint.mutate(
      {
        id,
        waypointId: editingWaypoint.id,
        data: {
          title: editWaypointTitle.trim(),
          locationRef: editWaypointLocationRef.trim() || undefined,
          storyBlocks: editWaypointBlocks.map((b) => ({
            id: b.id,
            type: b.type,
            ...(b.text !== undefined ? { text: b.text } : {}),
            ...(b.url !== undefined ? { url: b.url } : {}),
          })),
        },
      },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetTourQueryKey(id) });
          setEditingWaypoint(null);
          setEditWaypointTitle("");
          setEditWaypointLocationRef("");
          setEditWaypointBlocks([]);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          flashSaved();
        },
        onError: () => {
          Alert.alert("Save failed", "Could not save changes to this stop. Please try again.");
        },
      }
    );
  }

  // ─── Memory info handlers ──────────────────────────────────────────────────
  function handleOpenMemoryInfo() {
    setEditTourTitle(tour?.title ?? "");
    setEditCreatorName(tour?.creatorName ?? "");
    setIsMemoryInfoEditing(true);
  }

  function handleSaveMemoryInfo() {
    if (!editTourTitle.trim()) return;
    updateTour.mutate(
      { id, data: { title: editTourTitle.trim(), ...(editCreatorName.trim() ? { creatorName: editCreatorName.trim() } : {}) } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetTourQueryKey(id) });
          setIsMemoryInfoEditing(false);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          flashSaved();
        },
        onError: () => {
          Alert.alert("Save failed", "Could not update memory info. Please try again.");
        },
      }
    );
  }

  // ─── Auto-draft save indicator ─────────────────────────────────────────────
  function flashSaved() {
    if (savedTimer.current) clearTimeout(savedTimer.current);
    Animated.timing(saveIndicatorOpacity, {
      toValue: 1,
      duration: 180,
      useNativeDriver: true,
    }).start();
    savedTimer.current = setTimeout(() => {
      Animated.timing(saveIndicatorOpacity, {
        toValue: 0,
        duration: 500,
        useNativeDriver: true,
      }).start();
    }, 1400);
  }

  // ─── Derived state ─────────────────────────────────────────────────────────
  const waypoints = tour?.waypoints ?? [];
  // Minimum 1 stop required to publish — no maximum
  const canFinish = waypoints.length >= 1;

  // ─── Edit mode ─────────────────────────────────────────────────────────────
  // Pre-publish: unlimited edits allowed. Post-publish: exactly 1 edit.
  const EDIT_LIMIT = tour?.isPublished ? 1 : 999;
  const editsUsed = tour?.editCount ?? 0;
  const editsRemaining = EDIT_LIMIT - editsUsed;
  const isEditLocked = !!(tour?.isLocked || (tour?.isPublished && editsRemaining <= 0));

  // Lifecycle accent — shifts color temperature by memory state
  const lifecycleAccent = tour?.isLocked
    ? "rgba(150,100,200,0.85)"
    : tour?.isPublished || returnToWaiting === "true"
    ? "#FF9F1C"
    : "#E84855";
  const lifecycleAccentFaint = tour?.isLocked
    ? "rgba(150,100,200,0.14)"
    : tour?.isPublished || returnToWaiting === "true"
    ? "rgba(255,159,28,0.1)"
    : "rgba(232,72,85,0.08)";

  function handleGoToPreview() {
    if (!id) return;
    if (isEditMode && (returnToWaiting === "true" || tour?.isPublished)) {
      // Published memory: increment edit count before going to preview to mark session used
      incrementEdit.mutate(
        { id },
        {
          onSuccess: () => {
            router.push({
              pathname: "/(tabs)/create/preview",
              params: { tourCode, tourId, returnToWaiting: "true" },
            });
          },
          onError: () => {
            Alert.alert(
              "Unable to Preview",
              "This memory may have reached its edit limit or has already been experienced."
            );
          },
        }
      );
    } else {
      // Draft or create mode — no increment needed
      router.push({
        pathname: "/(tabs)/create/preview",
        params: { tourCode, tourId },
      });
    }
  }

  const panelTranslate = panelAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [SCREEN_HEIGHT + 100, 0],
  });

  const paddingBottom = Platform.OS === "web" ? 34 : insets.bottom + 16;
  const panelMaxHeight = SCREEN_HEIGHT * 0.82;

  // Stop list height: show up to MAX_VISIBLE_STOPS rows, partial row hints at more
  const stopsListHeight =
    waypoints.length === 0
      ? 0
      : Math.min(waypoints.length, MAX_VISIBLE_STOPS) * STOP_ROW_HEIGHT;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {isLoading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
      ) : (
        <>
          {/* ── Map + floating overlays ── */}
          <View style={styles.mapContainer}>
            <TourMap
              initialRegion={initialRegion}
              waypoints={waypoints}
              pendingCoord={pendingCoord}
              onPress={handleMapPress}
              flyTo={flyTo}
            />

            {/* Search bar + floating cinematic header */}
            <View style={[styles.searchOverlay, { top: insets.top + 10 }]}>
              {/* Compact floating header — shows memory context */}
              {!isPanelOpen && (
                <View style={styles.mapHeader}>
                  <TouchableOpacity
                    style={styles.mapHeaderBack}
                    onPress={() => router.back()}
                    activeOpacity={0.75}
                  >
                    <Feather name="arrow-left" size={17} color="rgba(255,255,255,0.65)" />
                  </TouchableOpacity>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.mapHeaderTitle} numberOfLines={1}>
                      {isEditMode ? (tour?.title ?? "—") : "New memory"}
                    </Text>
                    <Text style={[styles.mapHeaderSubtitle, { color: lifecycleAccent }]}>
                      {isEditMode
                        ? tour?.isLocked
                          ? "sealed · no more edits"
                          : tour?.isPublished
                          ? "waiting · released"
                          : "draft · still becoming"
                        : waypoints.length === 0
                        ? "tap the map to place a moment"
                        : `${waypoints.length} ${waypoints.length === 1 ? "moment" : "moments"} placed`}
                    </Text>
                  </View>
                  <Animated.View style={{ opacity: saveIndicatorOpacity, justifyContent: "center" }}>
                    <View style={[styles.mapHeaderSavedDot, { backgroundColor: lifecycleAccent }]} />
                  </Animated.View>
                </View>
              )}

              <View style={[styles.searchCard, { backgroundColor: colors.card }]}>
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
                  <TouchableOpacity
                    onPress={clearSearch}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Feather name="x-circle" size={17} color={colors.mutedForeground} />
                  </TouchableOpacity>
                ) : null}
              </View>

              {searchResults.length > 0 && (
                <View style={[styles.resultsCard, { backgroundColor: colors.card }]}>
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

            {/* Locate Me button */}
            {Platform.OS !== "web" && (
              <TouchableOpacity
                style={[styles.locateMeBtn, { backgroundColor: colors.card, shadowColor: "#000" }]}
                onPress={handleLocateMe}
                activeOpacity={0.8}
              >
                <Feather name="navigation" size={18} color={colors.primary} />
              </TouchableOpacity>
            )}

            {/* Selected place banner */}
            {searchedPlace && !isPanelOpen && (
              <View style={[styles.selectedBanner, { backgroundColor: colors.card }]}>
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

            {/* Tap hint */}
            {!searchedPlace && (
              <View style={styles.tapHint} pointerEvents="none">
                <View style={[styles.tapHintPill, { backgroundColor: "rgba(0,0,0,0.52)" }]}>
                  <Feather name="map-pin" size={12} color="rgba(255,255,255,0.85)" />
                  <Text style={styles.tapHintText}>Tap the map to pin a stop</Text>
                </View>
              </View>
            )}

            {/* Auto-draft save indicator — floats above the bottom panel */}
            <Animated.View
              style={[styles.savedPill, { opacity: saveIndicatorOpacity }]}
              pointerEvents="none"
            >
              <Feather name="check" size={11} color="#E84855" />
              <Text style={styles.savedPillText}>Saved</Text>
            </Animated.View>
          </View>

          {/* ── Bottom panel ── */}
          <View
            style={[
              styles.bottomPanel,
              {
                backgroundColor: colors.background,
                paddingBottom,
                borderTopColor: colors.border,
              },
            ]}
          >
            {/* ── Memory info (edit mode) ── */}
            {isEditMode && !isPanelOpen && (
              <View style={[styles.memoryInfoSection, { borderColor: colors.border, backgroundColor: colors.card }]}>
                {isMemoryInfoEditing ? (
                  <View style={styles.memoryInfoEditForm}>
                    <TextInput
                      style={[
                        styles.memoryInfoInput,
                        { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.background },
                      ]}
                      value={editTourTitle}
                      onChangeText={setEditTourTitle}
                      placeholder="Memory title"
                      placeholderTextColor={colors.mutedForeground}
                      maxLength={60}
                    />
                    <TextInput
                      style={[
                        styles.memoryInfoInput,
                        { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.background },
                      ]}
                      value={editCreatorName}
                      onChangeText={setEditCreatorName}
                      placeholder="Your name"
                      placeholderTextColor={colors.mutedForeground}
                      maxLength={40}
                    />
                    <View style={styles.memoryInfoSaveRow}>
                      <TouchableOpacity
                        style={[styles.memoryInfoCancelBtn, { borderColor: colors.border }]}
                        onPress={() => setIsMemoryInfoEditing(false)}
                      >
                        <Text style={[styles.memoryInfoCancelText, { color: colors.mutedForeground }]}>
                          Cancel
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.memoryInfoSaveBtn,
                          { backgroundColor: editTourTitle.trim() ? colors.primary : colors.muted },
                        ]}
                        onPress={handleSaveMemoryInfo}
                        disabled={!editTourTitle.trim() || updateTour.isPending}
                      >
                        {updateTour.isPending ? (
                          <ActivityIndicator color="#fff" size="small" />
                        ) : (
                          <Text
                            style={[
                              styles.memoryInfoSaveBtnText,
                              { color: editTourTitle.trim() ? "#fff" : colors.mutedForeground },
                            ]}
                          >
                            Save
                          </Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.memoryInfoRow}
                    onPress={handleOpenMemoryInfo}
                    activeOpacity={0.75}
                    disabled={isEditLocked}
                  >
                    <View style={[styles.memoryInfoAccentBar, { backgroundColor: lifecycleAccent }]} />
                    <View style={styles.memoryInfoText}>
                      <Text
                        style={[styles.memoryInfoTitle, { color: colors.foreground }]}
                        numberOfLines={1}
                      >
                        {tour?.title}
                      </Text>
                      <Text style={[styles.memoryInfoSub, { color: colors.mutedForeground }]}>
                        by {tour?.creatorName}
                      </Text>
                    </View>
                    {!isEditLocked && (
                      <Feather name="edit-2" size={14} color={colors.mutedForeground} style={{ opacity: 0.5 }} />
                    )}
                  </TouchableOpacity>
                )}
              </View>
            )}

            {/* ── Stop list header ── */}
            {waypoints.length > 0 && (
              <View style={styles.stopsHeader}>
                <View style={[styles.stopsHeaderAccent, { backgroundColor: lifecycleAccent }]} />
                <Text style={[styles.stopsHeaderTitle, { color: colors.foreground }]}>
                  The Journey
                </Text>
                <View style={[styles.stopsHeaderBadge, { backgroundColor: lifecycleAccentFaint }]}>
                  <Text style={[styles.stopsHeaderCount, { color: lifecycleAccent }]}>
                    {waypoints.length} {waypoints.length === 1 ? "stop" : "stops"}
                  </Text>
                </View>
              </View>
            )}

            {/* ── Stop timeline ── */}
            {waypoints.length > 0 && (
              <ScrollView
                style={[styles.stopsList, { maxHeight: stopsListHeight }]}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                nestedScrollEnabled
              >
                {waypoints.map((wp, i) => {
                  const blocks = (wp.storyBlocks as StoryBlockInput[] | null | undefined) ?? [];
                  const isFirst = i === 0;
                  const isLast = i === waypoints.length - 1;

                  return (
                    <View key={wp.id} style={[styles.timelineRow, !isLast && { marginBottom: 6 }]}>
                      {/* Spine */}
                      <View style={styles.timelineSpine}>
                        <View style={[styles.timelineDot, { backgroundColor: lifecycleAccent, shadowColor: lifecycleAccent }]}>
                          <Text style={styles.timelineDotText}>{i + 1}</Text>
                        </View>
                        {!isLast && <View style={[styles.timelineConnector, { backgroundColor: `${lifecycleAccent}28` }]} />}
                      </View>

                      {/* Card */}
                      <View style={[styles.timelineCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                        {/* Left: tappable edit area */}
                        <TouchableOpacity
                          style={styles.timelineCardBody}
                          onPress={() => handleOpenEditStop(wp)}
                          activeOpacity={0.72}
                          disabled={isEditMode && isEditLocked}
                        >
                          <Text style={[styles.timelineCardTitle, { color: colors.foreground }]} numberOfLines={1}>
                            {wp.title}
                          </Text>
                          {wp.locationRef ? (
                            <Text style={[styles.timelineCardSub, { color: colors.mutedForeground }]} numberOfLines={1}>
                              {wp.locationRef}
                            </Text>
                          ) : blocks.length > 0 ? (
                            <View style={styles.timelineBlockPills}>
                              {blocks.slice(0, 3).map((b, j) => (
                                <View key={j} style={[styles.timelineBlockPill, { backgroundColor: lifecycleAccentFaint }]}>
                                  <Text style={[styles.timelineBlockPillText, { color: lifecycleAccent }]}>
                                    {b.type === "text" ? "✦ note" : b.type === "image" ? "◆ photo" : b.type === "audio" ? "● voice" : "▶ video"}
                                  </Text>
                                </View>
                              ))}
                              {blocks.length > 3 && (
                                <Text style={[styles.timelineBlockMore, { color: colors.mutedForeground }]}>+{blocks.length - 3}</Text>
                              )}
                            </View>
                          ) : (
                            <Text style={[styles.timelineCardEmpty, { color: colors.mutedForeground }]}>
                              nothing left here yet…
                            </Text>
                          )}
                        </TouchableOpacity>

                        {/* Right: reorder + delete */}
                        <View style={[styles.timelineCardActions, { borderLeftColor: colors.border }]}>
                          <TouchableOpacity
                            onPress={() => handleReorderWaypoint(wp, "up")}
                            disabled={isFirst || updateWaypoint.isPending}
                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                            style={{ opacity: isFirst ? 0.18 : 0.55 }}
                          >
                            <Feather name="chevron-up" size={16} color={colors.foreground} />
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => handleReorderWaypoint(wp, "down")}
                            disabled={isLast || updateWaypoint.isPending}
                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                            style={{ opacity: isLast ? 0.18 : 0.55 }}
                          >
                            <Feather name="chevron-down" size={16} color={colors.foreground} />
                          </TouchableOpacity>
                          <View style={[styles.actionDivider, { backgroundColor: colors.border }]} />
                          <TouchableOpacity
                            onPress={() => handleDeleteWaypoint(wp)}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          >
                            <Feather name="trash-2" size={14} color={colors.mutedForeground} style={{ opacity: 0.55 }} />
                          </TouchableOpacity>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </ScrollView>
            )}

            {/* ── Empty state ── */}
            {waypoints.length === 0 && (
              <Text style={[styles.emptyHint, { color: colors.mutedForeground }]}>
                Search or tap the map to place your first moment.
              </Text>
            )}

            {/* ── Place another moment / capacity notice ── */}
            {waypoints.length > 0 && waypoints.length < MAX_STOPS && (
              <TouchableOpacity
                style={[styles.addStopBtn, { borderColor: `${lifecycleAccent}55` }]}
                onPress={focusSearch}
                activeOpacity={0.75}
              >
                <Feather name="plus" size={15} color={lifecycleAccent} />
                <Text style={[styles.addStopText, { color: lifecycleAccent }]}>
                  Place another moment
                </Text>
              </TouchableOpacity>
            )}
            {waypoints.length >= MAX_STOPS && (
              <View style={[styles.maxStopsNotice, { borderColor: colors.border }]}>
                <Feather name="info" size={14} color={colors.mutedForeground} />
                <Text style={[styles.maxStopsText, { color: colors.mutedForeground }]}>
                  Support for more than {MAX_STOPS} stops is coming in a future update.
                </Text>
              </View>
            )}

            {/* ── Edit mode: edits remaining / locked notice (only relevant post-publish) ── */}
            {isEditMode && (tour?.isPublished || tour?.isLocked) && (
              <View
                style={[
                  styles.editsRemainingRow,
                  {
                    backgroundColor: isEditLocked
                      ? "rgba(0,0,0,0.05)"
                      : "rgba(232,72,85,0.07)",
                    borderColor: isEditLocked
                      ? colors.border
                      : "rgba(232,72,85,0.2)",
                  },
                ]}
              >
                <Feather
                  name={isEditLocked ? "lock" : "edit-2"}
                  size={13}
                  color={isEditLocked ? colors.mutedForeground : colors.primary}
                />
                <Text
                  style={[
                    styles.editsRemainingText,
                    {
                      color: isEditLocked
                        ? colors.mutedForeground
                        : colors.primary,
                    },
                  ]}
                >
                  {isEditLocked
                    ? tour?.isLocked
                      ? "This memory has been experienced — no more changes"
                      : "Edit limit reached"
                    : editsRemaining === 1
                    ? "1 edit remaining after saving"
                    : `${editsRemaining} edits remaining after saving`}
                </Text>
              </View>
            )}

            {/* ── Atmosphere / Soundtrack ── */}
            {!isPanelOpen && tour && (
              <SoundtrackSelector
                tourId={id}
                soundtrackUrl={tour.soundtrackUrl}
                soundtrackStartMs={tour.soundtrackStartMs}
                soundtrackEndMs={tour.soundtrackEndMs}
                isDisabled={isEditMode && isEditLocked}
              />
            )}

            {/* ── CTA — Preview Journey (lifecycle-aware) ── */}
            {isEditMode && isEditLocked ? (
              <View style={[styles.finishButton, { backgroundColor: colors.muted, shadowColor: "transparent" }]}>
                <Feather name="lock" size={18} color={colors.mutedForeground} />
                <Text style={[styles.finishText, { color: colors.mutedForeground }]}>
                  Editing Unavailable
                </Text>
              </View>
            ) : (
              <>
                {isEditMode && tour?.isPublished && (
                  <View style={styles.repreviewBanner}>
                    <Feather name="alert-circle" size={13} color="rgba(255,159,28,0.85)" />
                    <Text style={styles.repreviewBannerText}>
                      Preview and re-approve before changes go live again.
                    </Text>
                  </View>
                )}
                <TouchableOpacity
                  style={[
                    styles.finishButton,
                    {
                      backgroundColor: canFinish ? colors.primary : colors.muted,
                      shadowColor: colors.primary,
                    },
                  ]}
                  onPress={handleGoToPreview}
                  disabled={!canFinish || incrementEdit.isPending}
                  activeOpacity={0.85}
                >
                  {incrementEdit.isPending ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <>
                      <Text style={[styles.finishText, { color: canFinish ? "#fff" : colors.mutedForeground }]}>
                        {!canFinish
                          ? "Add a stop to continue"
                          : isEditMode && tour?.isPublished
                          ? "Preview to Re-approve"
                          : "Preview Journey"}
                      </Text>
                      {canFinish && <Feather name="play" size={18} color="#fff" />}
                    </>
                  )}
                </TouchableOpacity>
              </>
            )}
          </View>
        </>
      )}

      {/* ── Story builder panel ──────────────────────────────────────────────
           IMPORTANT: This Animated.View must NEVER be conditionally mounted.
           useNativeDriver:true holds a reference to the native node by tag.
           If the view unmounts while the spring animation is still in-flight,
           iOS deallocates the node and the native driver writes to freed memory
           → EXC_BAD_ACCESS → Expo Go exits with no JS red screen.
           We keep it always mounted and use pointerEvents to block interaction
           when the panel is hidden off-screen.
      ── */}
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
        pointerEvents={isPanelOpen ? "auto" : "none"}
      >
        <View style={styles.panelHandle} />
        <Text style={[styles.panelTitle, { color: colors.foreground }]}>
          {isEditStopMode ? "Edit Stop" : "New Stop"}
        </Text>
        <TextInput
          ref={panelTitleInputRef}
          style={[
            styles.panelInput,
            {
              borderColor: colors.border,
              color: colors.foreground,
              backgroundColor: colors.background,
            },
          ]}
          placeholder="Name (e.g. Where it all started)"
          placeholderTextColor={colors.mutedForeground}
          value={currentPanelTitle}
          onChangeText={isEditStopMode ? setEditWaypointTitle : setWaypointTitle}
          returnKeyType="next"
          maxLength={60}
        />
        <TextInput
          style={[
            styles.panelLocationRefInput,
            {
              borderColor: colors.border,
              color: colors.mutedForeground,
              backgroundColor: colors.background,
            },
          ]}
          placeholder="Where (e.g. Sydney Opera House)"
          placeholderTextColor={colors.border}
          value={isEditStopMode ? editWaypointLocationRef : pendingLocationRef}
          onChangeText={isEditStopMode ? setEditWaypointLocationRef : setPendingLocationRef}
          returnKeyType="done"
          maxLength={80}
        />

        <ScrollView
          style={styles.panelScroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
        >
          <StoryBlockEditor
            blocks={isEditStopMode ? editWaypointBlocks : pendingBlocks}
            onAdd={(block) => {
              if (isEditStopMode) setEditWaypointBlocks((prev) => [...prev, block]);
              else setPendingBlocks((prev) => [...prev, block]);
            }}
            onUpdate={(blockId, changes) => {
              if (isEditStopMode) {
                setEditWaypointBlocks((prev) =>
                  prev.map((b) => (b.id === blockId ? { ...b, ...changes } : b))
                );
              } else {
                setPendingBlocks((prev) =>
                  prev.map((b) => (b.id === blockId ? { ...b, ...changes } : b))
                );
              }
            }}
            onRemove={(blockId) => {
              if (isEditStopMode)
                setEditWaypointBlocks((prev) => prev.filter((b) => b.id !== blockId));
              else setPendingBlocks((prev) => prev.filter((b) => b.id !== blockId));
            }}
            onMove={(blockId, direction) => {
              const setter = isEditStopMode ? setEditWaypointBlocks : setPendingBlocks;
              setter((prev) => {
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
            <Text style={[styles.panelCancelText, { color: colors.mutedForeground }]}>
              Cancel
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.panelConfirm,
              { backgroundColor: currentPanelTitle.trim() ? colors.primary : colors.muted },
            ]}
            onPress={isEditStopMode ? handleSaveEditStop : handleAddWaypoint}
            disabled={
              !currentPanelTitle.trim() ||
              (isEditStopMode ? updateWaypoint.isPending : addWaypoint.isPending)
            }
          >
            {(isEditStopMode ? updateWaypoint.isPending : addWaypoint.isPending) ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text
                style={[
                  styles.panelConfirmText,
                  { color: currentPanelTitle.trim() ? "#fff" : colors.mutedForeground },
                ]}
              >
                {isEditStopMode ? "Save Stop" : "Add Stop"}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },

  // Map
  mapContainer: { flex: 1, position: "relative" },

  // Search overlay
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

  // Locate Me button
  locateMeBtn: {
    position: "absolute",
    bottom: 80,
    right: 12,
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
    zIndex: 10,
  },

  // Selected place banner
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
  selectedName: { flex: 1, fontSize: 14, fontFamily: "Inter_600SemiBold" },
  pinHereBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  pinHereText: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: "#fff" },

  // Tap hint
  tapHint: {
    position: "absolute",
    bottom: 12,
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 5,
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
    paddingHorizontal: 14,
    paddingTop: 12,
    gap: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },

  // Stops list header
  stopsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 2,
  },
  stopsHeaderTitle: { fontSize: 13, fontFamily: "Inter_700Bold", letterSpacing: 0.4 },
  stopsHeaderCount: { fontSize: 12, fontFamily: "Inter_400Regular" },

  // Stop rows
  stopsList: { flexGrow: 0 },
  stopRow: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    paddingHorizontal: 12,
    borderWidth: 1,
    gap: 10,
  },
  stopBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  stopBadgeText: { fontSize: 12, fontFamily: "Inter_700Bold", color: "#fff" },
  stopInfo: { flex: 1, gap: 1, overflow: "hidden" },
  stopTitle: { fontSize: 14, fontFamily: "Inter_500Medium" },
  stopBlockCount: { fontSize: 11, fontFamily: "Inter_400Regular" },
  stopLocationRef: { fontSize: 11, fontFamily: "Inter_400Regular", letterSpacing: 0.1 },
  stopActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  reorderBtn: { padding: 2 },
  actionDivider: { width: 1, height: 18, marginHorizontal: 2 },

  // Empty state
  emptyHint: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    paddingVertical: 4,
  },

  // Add another stop
  addStopBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderRadius: 12,
    borderWidth: 1.5,
    paddingVertical: 11,
  },
  addStopText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },

  // Edit mode status row
  editsRemainingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 9,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 11,
  },
  editsRemainingText: {
    flex: 1,
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    lineHeight: 16,
  },

  // Stop capacity notice
  maxStopsNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  maxStopsText: {
    flex: 1,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    lineHeight: 17,
  },

  // Finish / publish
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

  // Story builder panel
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
  panelLocationRefInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    marginTop: 6,
    opacity: 0.85,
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

  // Stop row left tappable area
  stopRowLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingRight: 4,
  },

  // Memory info section (edit mode)
  memoryInfoSection: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 10,
    overflow: "hidden",
  },
  memoryInfoRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 10,
  },
  memoryInfoText: { flex: 1 },
  memoryInfoTitle: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    lineHeight: 18,
  },
  memoryInfoSub: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    lineHeight: 16,
    marginTop: 1,
  },
  memoryInfoEditForm: {
    padding: 12,
    gap: 8,
  },
  memoryInfoInput: {
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  memoryInfoSaveRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 2,
  },
  memoryInfoCancelBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    borderWidth: 1.5,
    paddingVertical: 10,
  },
  memoryInfoCancelText: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  memoryInfoSaveBtn: {
    flex: 2,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    paddingVertical: 10,
  },
  memoryInfoSaveBtnText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },

  // ── Floating map header ────────────────────────────────────────────────────
  mapHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  mapHeaderBack: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: "rgba(0,0,0,0.38)",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  mapHeaderTitle: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.9)",
  },
  mapHeaderSubtitle: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    marginTop: 1,
    opacity: 0.9,
  },
  mapHeaderSavedDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    flexShrink: 0,
  },

  // ── Stop timeline ──────────────────────────────────────────────────────────
  timelineRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 10,
  },
  timelineSpine: {
    width: 26,
    alignItems: "center",
    flexShrink: 0,
    paddingTop: 2,
  },
  timelineDot: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    shadowOpacity: 0.4,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  timelineDotText: {
    fontSize: 11,
    fontFamily: "Inter_700Bold",
    color: "#fff",
  },
  timelineConnector: {
    width: 1.5,
    flex: 1,
    marginTop: 4,
    borderRadius: 1,
  },
  timelineCard: {
    flex: 1,
    flexDirection: "row",
    alignItems: "stretch",
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
  },
  timelineCardBody: {
    flex: 1,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  timelineCardTitle: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
  },
  timelineCardSub: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 3,
  },
  timelineCardEmpty: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    fontStyle: "italic",
    marginTop: 3,
  },
  timelineBlockPills: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
    marginTop: 5,
  },
  timelineBlockPill: {
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  timelineBlockPillText: {
    fontSize: 10,
    fontFamily: "Inter_500Medium",
  },
  timelineBlockMore: {
    fontSize: 10,
    fontFamily: "Inter_400Regular",
    alignSelf: "center",
  },
  timelineCardActions: {
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderLeftWidth: StyleSheet.hairlineWidth,
  },

  // ── Stops header accent pieces ─────────────────────────────────────────────
  stopsHeaderAccent: {
    width: 3,
    height: 14,
    borderRadius: 2,
    marginRight: 2,
  },
  stopsHeaderBadge: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },

  // ── Memory info accent bar ─────────────────────────────────────────────────
  memoryInfoAccentBar: {
    width: 3,
    height: 32,
    borderRadius: 2,
    marginRight: 8,
    flexShrink: 0,
  },

  // Re-preview required banner (Waiting mode edit)
  repreviewBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(255,159,28,0.07)",
    borderWidth: 1,
    borderColor: "rgba(255,159,28,0.22)",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  repreviewBannerText: {
    flex: 1,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,159,28,0.85)",
    lineHeight: 17,
  },

  // Auto-draft save indicator
  savedPill: {
    position: "absolute",
    bottom: 14,
    alignSelf: "center",
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: "rgba(255,255,255,0.94)",
    borderRadius: 20,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  savedPillText: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    color: "#E84855",
    opacity: 0.85,
  },
});
