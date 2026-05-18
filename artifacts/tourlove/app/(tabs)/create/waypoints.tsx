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

import TourMap from "@/components/TourMap";
import { SoundtrackSelector } from "@/components/SoundtrackSelector";
import type { StoryBlockInput } from "@/components/StoryBlockEditor";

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
const MAX_STOPS = 2;

function parsePlaceName(result: NominatimResult): { primary: string; secondary: string } {
  const parts = result.display_name.split(", ");
  const primary =
    result.name && result.name.length > 0 && result.name !== result.display_name
      ? result.name
      : parts[0];
  const secondary = parts.slice(1, 3).join(", ");
  return { primary, secondary };
}

function dotColorForType(type: string): string {
  if (type === "image") return "#E84855";
  if (type === "audio") return "#FF9F1C";
  if (type === "video") return "rgba(150,100,200,0.85)";
  return "rgba(255,255,255,0.45)";
}

export default function WaypointsScreen() {
  const insets = useSafeAreaInsets();
  const { tourId, tourCode, isEditMode: isEditModeParam, returnToWaiting } =
    useLocalSearchParams<{
      tourId: string;
      tourCode: string;
      isEditMode?: string;
      returnToWaiting?: string;
    }>();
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
  const [pendingTitle, setPendingTitle] = useState("");
  const [pendingLocationRef, setPendingLocationRef] = useState("");

  const [isMemoryInfoEditing, setIsMemoryInfoEditing] = useState(false);
  const [editTourTitle, setEditTourTitle] = useState("");
  const [editCreatorName, setEditCreatorName] = useState("");

  const saveIndicatorOpacity = useRef(new Animated.Value(0)).current;
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number } | null>(null);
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

  // ─── Search ────────────────────────────────────────────────────────────────
  async function fetchSearchResults(q: string) {
    if (q.trim().length < 2) { setSearchResults([]); return; }
    setIsSearching(true);
    try {
      const bias = userLocation
        ? `&viewbox=${userLocation.longitude - 0.5},${userLocation.latitude + 0.5},${userLocation.longitude + 0.5},${userLocation.latitude - 0.5}&bounded=0`
        : "";
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=6&addressdetails=0${bias}`;
      const res = await fetch(url, { headers: { "User-Agent": "Lumora/1.0", "Accept-Language": "en" } });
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
    setPendingTitle(searchedPlace.name);
    setPendingLocationRef(searchedPlace.locationRef);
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

  // ─── Map interactions ──────────────────────────────────────────────────────
  function handleMapPress(coordinate: MarkerCoord) {
    if (waypoints.length >= MAX_STOPS) return;
    Keyboard.dismiss();
    setSearchQuery("");
    setSearchResults([]);
    setSearchedPlace(null);
    setPendingCoord(coordinate);
    setPendingTitle("");
    setPendingLocationRef("");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }

  function clearPendingCoord() {
    setPendingCoord(null);
    setPendingTitle("");
    setPendingLocationRef("");
  }

  // ─── Navigate to Moment Composer ──────────────────────────────────────────
  function handleGoToNewStop() {
    if (!pendingCoord) return;
    const params: Record<string, string> = {
      tourId: tourId ?? "",
      tourCode: tourCode ?? "",
      pendingLat: pendingCoord.latitude.toString(),
      pendingLng: pendingCoord.longitude.toString(),
    };
    if (pendingTitle.trim()) params.pendingTitle = pendingTitle.trim();
    if (pendingLocationRef.trim()) params.pendingLocationRef = pendingLocationRef.trim();
    if (isEditMode) params.isEditMode = "true";
    if (returnToWaiting === "true") params.returnToWaiting = "true";
    clearPendingCoord();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push({ pathname: "/(tabs)/create/moment-composer", params });
  }

  function handleOpenEditStop(wp: Waypoint) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({
      pathname: "/(tabs)/create/moment-composer",
      params: {
        tourId: tourId ?? "",
        tourCode: tourCode ?? "",
        waypointId: wp.id.toString(),
        ...(isEditMode ? { isEditMode: "true" } : {}),
        ...(returnToWaiting === "true" ? { returnToWaiting: "true" } : {}),
      },
    });
  }

  // ─── Waypoint CRUD ─────────────────────────────────────────────────────────
  function handleDeleteWaypoint(wp: Waypoint) {
    Alert.alert("Remove moment?", `Remove "${wp.title}" from the journey?`, [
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

  function handleStopOverflow(wp: Waypoint, isFirst: boolean, isLast: boolean) {
    const options: Alert["alert"] extends (...args: infer A) => void ? A[2] : never = [];
    if (!isFirst)
      (options as Array<{ text: string; onPress: () => void; style?: "destructive" | "cancel" }>).push({
        text: "Move Up",
        onPress: () => handleReorderWaypoint(wp, "up"),
      });
    if (!isLast)
      (options as Array<{ text: string; onPress: () => void; style?: "destructive" | "cancel" }>).push({
        text: "Move Down",
        onPress: () => handleReorderWaypoint(wp, "down"),
      });
    (options as Array<{ text: string; onPress: () => void; style?: "destructive" | "cancel" }>).push({
      text: "Remove",
      style: "destructive",
      onPress: () => handleDeleteWaypoint(wp),
    });
    (options as Array<{ text: string; onPress: () => void; style?: "destructive" | "cancel" }>).push({
      text: "Cancel",
      style: "cancel",
      onPress: () => {},
    });
    Alert.alert(wp.title, undefined, options as Parameters<typeof Alert.alert>[2]);
  }

  // ─── Memory info ──────────────────────────────────────────────────────────
  function handleOpenMemoryInfo() {
    setEditTourTitle(tour?.title ?? "");
    setEditCreatorName(tour?.creatorName ?? "");
    setIsMemoryInfoEditing(true);
  }

  function handleSaveMemoryInfo() {
    if (!editTourTitle.trim()) return;
    updateTour.mutate(
      {
        id,
        data: {
          title: editTourTitle.trim(),
          ...(editCreatorName.trim() ? { creatorName: editCreatorName.trim() } : {}),
        },
      },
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
  const canFinish = waypoints.length >= 1;

  const EDIT_LIMIT = tour?.isPublished ? 1 : 999;
  const editsUsed = tour?.editCount ?? 0;
  const editsRemaining = EDIT_LIMIT - editsUsed;
  const isEditLocked = !!(tour?.isLocked || (tour?.isPublished && editsRemaining <= 0));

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
      router.push({
        pathname: "/(tabs)/create/preview",
        params: { tourCode, tourId },
      });
    }
  }

  const paddingBottom = Platform.OS === "web" ? 34 : insets.bottom + 16;

  return (
    <View style={styles.container}>
      {isLoading ? (
        <View style={styles.loading}>
          <ActivityIndicator color="#E84855" size="large" />
        </View>
      ) : (
        <>
          {/* ── Full-screen map ── */}
          <View style={StyleSheet.absoluteFill}>
            <TourMap
              initialRegion={initialRegion}
              waypoints={waypoints}
              pendingCoord={pendingCoord}
              onPress={handleMapPress}
              flyTo={flyTo}
            />
          </View>

          {/* ── Floating header + search ── */}
          <View style={[styles.headerOverlay, { top: insets.top + 10 }]}>
            {/* Compact floating header */}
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
                    ? "tap the map to plant a moment"
                    : `${waypoints.length} ${waypoints.length === 1 ? "moment" : "moments"} planted`}
                </Text>
              </View>
              {/* Locate me + save indicator */}
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Animated.View style={{ opacity: saveIndicatorOpacity }}>
                  <View style={[styles.savedDot, { backgroundColor: lifecycleAccent }]} />
                </Animated.View>
                {Platform.OS !== "web" && (
                  <TouchableOpacity
                    style={styles.locateBtn}
                    onPress={handleLocateMe}
                    activeOpacity={0.8}
                  >
                    <Feather name="navigation" size={15} color="#E84855" />
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* Search bar */}
            <View style={styles.searchCard}>
              <Feather
                name="search"
                size={16}
                color={searchQuery ? "#E84855" : "rgba(255,255,255,0.32)"}
              />
              <TextInput
                ref={searchInputRef}
                style={styles.searchInput}
                placeholder="Search places, landmarks…"
                placeholderTextColor="rgba(255,255,255,0.28)"
                value={searchQuery}
                onChangeText={handleSearchChange}
                returnKeyType="search"
                onSubmitEditing={() => fetchSearchResults(searchQuery)}
                autoCorrect={false}
                autoCapitalize="none"
              />
              {isSearching ? (
                <ActivityIndicator size="small" color="#E84855" />
              ) : searchQuery.length > 0 ? (
                <TouchableOpacity onPress={clearSearch} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                  <Feather name="x-circle" size={16} color="rgba(255,255,255,0.35)" />
                </TouchableOpacity>
              ) : null}
            </View>

            {/* Search results */}
            {searchResults.length > 0 && (
              <View style={styles.resultsCard}>
                {searchResults.map((result, idx) => {
                  const { primary, secondary } = parsePlaceName(result);
                  return (
                    <TouchableOpacity
                      key={result.place_id}
                      style={[
                        styles.resultRow,
                        idx < searchResults.length - 1 && styles.resultRowBorder,
                      ]}
                      onPress={() => handleSelectResult(result)}
                      activeOpacity={0.7}
                    >
                      <View style={styles.resultIcon}>
                        <Feather name="map-pin" size={12} color="#E84855" />
                      </View>
                      <View style={styles.resultTextGroup}>
                        <Text style={styles.resultPrimary} numberOfLines={1}>{primary}</Text>
                        {secondary ? (
                          <Text style={styles.resultSecondary} numberOfLines={1}>{secondary}</Text>
                        ) : null}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>

          {/* ── Journey overlay (bottom glass panel) ── */}
          <View style={[styles.journeyOverlay, { paddingBottom }]}>
            {/* Ghost note — pin placed, awaiting name */}
            {pendingCoord && !searchedPlace && (
              <View style={[styles.ghostNoteCard, { borderColor: `${lifecycleAccent}35` }]}>
                <View style={styles.ghostNoteLeft}>
                  <View style={[styles.ghostNoteDot, { backgroundColor: lifecycleAccent, shadowColor: lifecycleAccent }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.ghostNoteTitle}>Pin placed</Text>
                    <Text style={styles.ghostNoteSub}>Tap to compose this moment</Text>
                  </View>
                </View>
                <View style={styles.ghostNoteRight}>
                  <TouchableOpacity
                    style={[styles.ghostNoteBtn, { backgroundColor: lifecycleAccent, shadowColor: lifecycleAccent }]}
                    onPress={handleGoToNewStop}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.ghostNoteBtnText}>Compose</Text>
                    <Feather name="arrow-right" size={13} color="#fff" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={clearPendingCoord}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    style={{ padding: 2 }}
                  >
                    <Feather name="x" size={15} color="rgba(255,255,255,0.28)" />
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* Selected place banner */}
            {searchedPlace && !pendingCoord && (
              <View style={styles.selectedBanner}>
                <View style={styles.selectedIconWrap}>
                  <Feather name="map-pin" size={15} color="#E84855" />
                </View>
                <Text style={styles.selectedName} numberOfLines={1}>
                  {searchedPlace.name}
                </Text>
                <TouchableOpacity
                  style={styles.pinHereBtn}
                  onPress={handlePinSearchedPlace}
                  activeOpacity={0.85}
                >
                  <Text style={styles.pinHereText}>Pin Here</Text>
                  <Feather name="arrow-right" size={13} color="#fff" />
                </TouchableOpacity>
              </View>
            )}

            {/* Memory info (edit mode) */}
            {isEditMode && (
              <View style={[styles.memoryInfoSection, { borderColor: "rgba(255,255,255,0.08)" }]}>
                {isMemoryInfoEditing ? (
                  <View style={styles.memoryInfoEditForm}>
                    <TextInput
                      style={styles.memoryInfoInput}
                      value={editTourTitle}
                      onChangeText={setEditTourTitle}
                      placeholder="Memory title"
                      placeholderTextColor="rgba(255,255,255,0.28)"
                      maxLength={60}
                    />
                    <TextInput
                      style={styles.memoryInfoInput}
                      value={editCreatorName}
                      onChangeText={setEditCreatorName}
                      placeholder="Your name"
                      placeholderTextColor="rgba(255,255,255,0.28)"
                      maxLength={40}
                    />
                    <View style={styles.memoryInfoSaveRow}>
                      <TouchableOpacity
                        style={styles.memoryInfoCancelBtn}
                        onPress={() => setIsMemoryInfoEditing(false)}
                      >
                        <Text style={styles.memoryInfoCancelText}>Cancel</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.memoryInfoSaveBtn,
                          { backgroundColor: editTourTitle.trim() ? "#E84855" : "rgba(255,255,255,0.1)" },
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
                              { color: editTourTitle.trim() ? "#fff" : "rgba(255,255,255,0.38)" },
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
                      <Text style={styles.memoryInfoTitle} numberOfLines={1}>
                        {tour?.title}
                      </Text>
                      <Text style={styles.memoryInfoSub}>by {tour?.creatorName}</Text>
                    </View>
                    {!isEditLocked && (
                      <Feather name="edit-2" size={13} color="rgba(255,255,255,0.3)" />
                    )}
                  </TouchableOpacity>
                )}
              </View>
            )}

            {/* Moments header */}
            {waypoints.length > 0 && (
              <View style={styles.momentsHeader}>
                <Text style={[styles.momentsTitle, { color: lifecycleAccent }]}>✦ MOMENTS</Text>
                <View style={[styles.momentsBadge, { backgroundColor: lifecycleAccentFaint }]}>
                  <Text style={[styles.momentsBadgeText, { color: lifecycleAccent }]}>
                    {waypoints.length} {waypoints.length === 1 ? "stop" : "stops"}
                  </Text>
                </View>
              </View>
            )}

            {/* Cinematic stop cards */}
            {waypoints.length > 0 && (
              <ScrollView
                style={[styles.stopsList, { maxHeight: Math.min(waypoints.length, 3.5) * 76 }]}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                nestedScrollEnabled
              >
                {waypoints.map((wp, i) => {
                  const blocks = (wp.storyBlocks as StoryBlockInput[] | null | undefined) ?? [];
                  const isFirst = i === 0;
                  const isLast = i === waypoints.length - 1;
                  return (
                    <View
                      key={wp.id}
                      style={[
                        styles.momentCard,
                        !isLast && styles.momentCardBorder,
                        { borderLeftColor: `${lifecycleAccent}30` },
                      ]}
                    >
                      {/* Glow number */}
                      <View style={styles.momentBadgeWrap}>
                        <View
                          style={[
                            styles.momentBadgeGlow,
                            { backgroundColor: `${lifecycleAccent}20` },
                          ]}
                        />
                        <View style={[styles.momentBadge, { borderColor: `${lifecycleAccent}45` }]}>
                          <Text style={[styles.momentBadgeNum, { color: lifecycleAccent }]}>
                            {i + 1}
                          </Text>
                        </View>
                      </View>

                      {/* Content */}
                      <TouchableOpacity
                        style={{ flex: 1 }}
                        onPress={() => handleOpenEditStop(wp)}
                        activeOpacity={0.7}
                        disabled={isEditMode && isEditLocked}
                      >
                        <Text style={styles.momentTitle} numberOfLines={1}>
                          {wp.title}
                        </Text>
                        {wp.locationRef ? (
                          <Text style={styles.momentSub} numberOfLines={1}>
                            {wp.locationRef}
                          </Text>
                        ) : blocks.length > 0 ? (
                          <View style={styles.momentDots}>
                            {blocks.slice(0, 6).map((b, j) => (
                              <View
                                key={j}
                                style={[
                                  styles.momentDot,
                                  { backgroundColor: dotColorForType(b.type) },
                                ]}
                              />
                            ))}
                          </View>
                        ) : (
                          <Text style={styles.momentEmpty}>nothing here yet…</Text>
                        )}
                      </TouchableOpacity>

                      {/* Overflow menu */}
                      <TouchableOpacity
                        style={styles.momentOverflow}
                        onPress={() => handleStopOverflow(wp, isFirst, isLast)}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        disabled={isEditMode && isEditLocked}
                      >
                        <Feather name="more-vertical" size={16} color="rgba(255,255,255,0.25)" />
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </ScrollView>
            )}

            {/* Empty hint */}
            {waypoints.length === 0 && !pendingCoord && !searchedPlace && (
              <Text style={styles.emptyHint}>
                Search or tap the map to plant your first moment.
              </Text>
            )}

            {/* Place another moment */}
            {waypoints.length > 0 && waypoints.length < MAX_STOPS && !pendingCoord && (
              <TouchableOpacity
                style={[styles.addStopBtn, { borderColor: `${lifecycleAccent}50` }]}
                onPress={() => searchInputRef.current?.focus()}
                activeOpacity={0.75}
              >
                <Feather name="plus" size={14} color={lifecycleAccent} />
                <Text style={[styles.addStopText, { color: lifecycleAccent }]}>
                  Place another moment
                </Text>
              </TouchableOpacity>
            )}

            {/* Max stops notice */}
            {waypoints.length >= MAX_STOPS && !pendingCoord && (
              <View style={styles.maxStopsNotice}>
                <Feather name="info" size={13} color="rgba(255,255,255,0.3)" />
                <Text style={styles.maxStopsText}>
                  Support for more than {MAX_STOPS} stops is coming soon.
                </Text>
              </View>
            )}

            {/* Edit mode notices */}
            {isEditMode && (tour?.isPublished || tour?.isLocked) && (
              <View
                style={[
                  styles.editsRow,
                  {
                    backgroundColor: isEditLocked
                      ? "rgba(255,255,255,0.03)"
                      : "rgba(232,72,85,0.07)",
                    borderColor: isEditLocked ? "rgba(255,255,255,0.08)" : "rgba(232,72,85,0.2)",
                  },
                ]}
              >
                <Feather
                  name={isEditLocked ? "lock" : "edit-2"}
                  size={12}
                  color={isEditLocked ? "rgba(255,255,255,0.32)" : "#E84855"}
                />
                <Text
                  style={[
                    styles.editsText,
                    { color: isEditLocked ? "rgba(255,255,255,0.32)" : "#E84855" },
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

            {/* Soundtrack */}
            {tour && (
              <SoundtrackSelector
                tourId={id}
                soundtrackUrl={tour.soundtrackUrl}
                soundtrackStartMs={tour.soundtrackStartMs}
                soundtrackEndMs={tour.soundtrackEndMs}
                isDisabled={isEditMode && isEditLocked}
              />
            )}

            {/* Re-approve banner */}
            {isEditMode && tour?.isPublished && (
              <View style={styles.repreviewBanner}>
                <Feather name="alert-circle" size={12} color="rgba(255,159,28,0.85)" />
                <Text style={styles.repreviewBannerText}>
                  Preview and re-approve before changes go live again.
                </Text>
              </View>
            )}

            {/* CTA */}
            {isEditMode && isEditLocked ? (
              <View style={styles.finishBtnLocked}>
                <Feather name="lock" size={17} color="rgba(255,255,255,0.3)" />
                <Text style={styles.finishBtnLockedText}>Editing Unavailable</Text>
              </View>
            ) : (
              <TouchableOpacity
                style={[
                  styles.finishBtn,
                  {
                    backgroundColor: canFinish ? "#E84855" : "rgba(255,255,255,0.07)",
                    shadowColor: canFinish ? "#E84855" : "transparent",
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
                    <Text
                      style={[
                        styles.finishBtnText,
                        { color: canFinish ? "#fff" : "rgba(255,255,255,0.32)" },
                      ]}
                    >
                      {!canFinish
                        ? "Add a moment to continue"
                        : isEditMode && tour?.isPublished
                        ? "Preview to Re-approve"
                        : "Preview Journey"}
                    </Text>
                    {canFinish && <Feather name="play" size={16} color="#fff" />}
                  </>
                )}
              </TouchableOpacity>
            )}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0205" },
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },

  // Header overlay (floating, top of map)
  headerOverlay: {
    position: "absolute",
    left: 12,
    right: 12,
    zIndex: 20,
    gap: 6,
  },
  mapHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(10,2,5,0.82)",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.1)",
  },
  mapHeaderBack: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.07)",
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
    letterSpacing: 0.2,
  },
  savedDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  locateBtn: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: "rgba(255,255,255,0.07)",
    alignItems: "center",
    justifyContent: "center",
  },

  // Search
  searchCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(10,2,5,0.88)",
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 11,
    gap: 9,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.09)",
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.9)",
    paddingVertical: 0,
  },
  resultsCard: {
    backgroundColor: "rgba(10,2,5,0.96)",
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.09)",
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 13,
    paddingVertical: 11,
    gap: 10,
  },
  resultRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.07)",
  },
  resultIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: "rgba(232,72,85,0.12)",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  resultTextGroup: { flex: 1, gap: 1 },
  resultPrimary: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.9)",
  },
  resultSecondary: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.4)",
  },

  // Journey glass overlay (bottom)
  journeyOverlay: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(10,2,5,0.94)",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(232,72,85,0.2)",
    paddingTop: 10,
    paddingHorizontal: 16,
    gap: 10,
    zIndex: 10,
  },

  // Ghost note card
  ghostNoteCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(255,255,255,0.04)",
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 11,
    gap: 10,
  },
  ghostNoteLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  ghostNoteDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    shadowOpacity: 0.6,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
    flexShrink: 0,
  },
  ghostNoteTitle: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.88)",
  },
  ghostNoteSub: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.38)",
    marginTop: 1,
  },
  ghostNoteRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flexShrink: 0,
  },
  ghostNoteBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  ghostNoteBtnText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },

  // Selected place banner
  selectedBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.05)",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.09)",
  },
  selectedIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: "rgba(232,72,85,0.13)",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  selectedName: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.88)",
  },
  pinHereBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#E84855",
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  pinHereText: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },

  // Memory info (edit mode)
  memoryInfoSection: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  memoryInfoEditForm: { padding: 12, gap: 8 },
  memoryInfoInput: {
    backgroundColor: "rgba(30,10,14,0.8)",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(232,72,85,0.3)",
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.9)",
  },
  memoryInfoSaveRow: { flexDirection: "row", gap: 8, marginTop: 2 },
  memoryInfoCancelBtn: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
  },
  memoryInfoCancelText: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.4)",
  },
  memoryInfoSaveBtn: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: "center",
  },
  memoryInfoSaveBtnText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  memoryInfoRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 13,
    paddingVertical: 11,
    gap: 10,
  },
  memoryInfoAccentBar: { width: 3, height: 32, borderRadius: 2 },
  memoryInfoText: { flex: 1, gap: 1 },
  memoryInfoTitle: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.9)",
  },
  memoryInfoSub: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.38)",
  },

  // Moments header
  momentsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 2,
  },
  momentsTitle: {
    fontSize: 11,
    fontFamily: "Inter_700Bold",
    letterSpacing: 1.5,
    textTransform: "uppercase",
  },
  momentsBadge: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  momentsBadgeText: { fontSize: 11, fontFamily: "Inter_500Medium" },

  // Stop cards
  stopsList: { flexGrow: 0 },
  momentCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 2,
    borderLeftWidth: 0,
  },
  momentCardBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.07)",
  },
  momentBadgeWrap: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  momentBadgeGlow: {
    position: "absolute",
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  momentBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  momentBadgeNum: {
    fontSize: 12,
    fontFamily: "Inter_700Bold",
  },
  momentTitle: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.88)",
  },
  momentSub: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.38)",
    marginTop: 2,
  },
  momentDots: {
    flexDirection: "row",
    gap: 5,
    marginTop: 4,
    alignItems: "center",
  },
  momentDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  momentEmpty: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.22)",
    fontStyle: "italic",
    marginTop: 2,
  },
  momentOverflow: {
    padding: 4,
    flexShrink: 0,
  },

  // Misc
  emptyHint: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.3)",
    textAlign: "center",
    paddingVertical: 4,
  },
  addStopBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderRadius: 12,
    borderWidth: 1.5,
    paddingVertical: 10,
  },
  addStopText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  maxStopsNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 2,
  },
  maxStopsText: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.3)",
    flex: 1,
  },
  editsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  editsText: { fontSize: 12, fontFamily: "Inter_400Regular", flex: 1 },
  repreviewBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 2,
  },
  repreviewBannerText: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,159,28,0.8)",
    flex: 1,
  },

  // Finish button
  finishBtn: {
    borderRadius: 16,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    shadowOpacity: 0.32,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 5 },
    elevation: 7,
  },
  finishBtnText: { fontSize: 16, fontFamily: "Inter_600SemiBold", letterSpacing: -0.2 },
  finishBtnLocked: {
    borderRadius: 16,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    backgroundColor: "rgba(255,255,255,0.07)",
  },
  finishBtnLockedText: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.3)",
  },

  // Unused stopsHeaderAccent (keep for backward compat)
  stopsHeaderAccent: { width: 3, height: 14, borderRadius: 2 },
  stopsHeaderBadge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  stopsHeaderCount: { fontSize: 11, fontFamily: "Inter_400Regular" },
});
