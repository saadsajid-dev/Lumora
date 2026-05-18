import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Keyboard,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  useGetTour,
  useDeleteWaypoint,
  getGetTourQueryKey,
} from "@workspace/api-client-react";
import type { Waypoint } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

import TourMap from "@/components/TourMap";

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

const MAX_STOPS = 2;
const STOP_COLORS = ["#E84855", "#FF9F1C"];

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

  const deleteWaypoint = useDeleteWaypoint();

  const [initialRegion, setInitialRegion] = useState<FlyToRegion | null>(null);
  const [flyTo, setFlyTo] = useState<FlyToRegion | null>(null);

  const [pendingCoord, setPendingCoord] = useState<MarkerCoord | null>(null);
  const [pendingTitle, setPendingTitle] = useState("");
  const [pendingLocationRef, setPendingLocationRef] = useState("");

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

  // Floating animation for empty-state label
  const floatAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, { toValue: -8, duration: 2400, useNativeDriver: true }),
        Animated.timing(floatAnim, { toValue: 0, duration: 2400, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [floatAnim]);

  useEffect(() => {
    if (Platform.OS === "web") return;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return;
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const region = {
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
        latitudeDelta: 0.012,
        longitudeDelta: 0.012,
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
        latitudeDelta: 0.012,
        longitudeDelta: 0.012,
      };
      setUserLocation({ latitude: loc.coords.latitude, longitude: loc.coords.longitude });
      setFlyTo({ ...region });
    } catch {
      if (userLocation) {
        setFlyTo({
          latitude: userLocation.latitude,
          longitude: userLocation.longitude,
          latitudeDelta: 0.012,
          longitudeDelta: 0.012,
        });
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

  // ─── Stop navigation ──────────────────────────────────────────────────────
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

  function handleWaypointPress(wp: Waypoint) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Alert.alert(wp.title || "Unnamed stop", wp.locationRef || undefined, [
      { text: "Edit this stop", onPress: () => handleOpenEditStop(wp) },
      {
        text: "Remove stop",
        style: "destructive",
        onPress: () =>
          Alert.alert("Remove moment?", `Remove "${wp.title || "this stop"}" from the journey?`, [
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
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    },
                  }
                );
              },
            },
          ]),
      },
      { text: "Cancel", style: "cancel" },
    ]);
  }

  // ─── Navigate to Soundtrack ───────────────────────────────────────────────
  function handleGoToSoundtrack() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push({
      pathname: "/(tabs)/create/soundtrack",
      params: {
        tourId: tourId ?? "",
        tourCode: tourCode ?? "",
        ...(isEditMode ? { isEditMode: "true" } : {}),
        ...(returnToWaiting === "true" ? { returnToWaiting: "true" } : {}),
      },
    });
  }

  // ─── Derived ──────────────────────────────────────────────────────────────
  const waypoints = tour?.waypoints ?? [];
  const namedWaypoints = waypoints.filter((wp) => !!wp.title);
  const showBottomStrip = namedWaypoints.length > 0 && !pendingCoord;
  const showGhostCta = !!pendingCoord;
  const atLimit = waypoints.length >= MAX_STOPS;

  const paddingBottom = Platform.OS === "web" ? 26 : insets.bottom + 10;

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
              onWaypointPress={handleWaypointPress}
            />
          </View>

          {/* ── Top overlay ── */}
          <View style={[styles.topOverlay, { top: insets.top + 8 }]}>
            {/* Floating memory title + status */}
            {tour && (
              <View style={styles.titleArea}>
                <Text style={styles.tourTitle} numberOfLines={1}>{tour.title}</Text>
                <Text style={styles.tourStatus}>
                  {waypoints.length === 0
                    ? "Draft"
                    : `Draft · ${waypoints.length} stop${waypoints.length === 1 ? "" : "s"} placed`}
                </Text>
              </View>
            )}

            {/* Search row: back orb + input */}
            <View style={styles.searchRow}>
              <TouchableOpacity
                style={styles.backOrb}
                onPress={() => router.back()}
                activeOpacity={0.8}
              >
                <Feather name="arrow-left" size={17} color="rgba(255,255,255,0.65)" />
              </TouchableOpacity>

              <View style={styles.searchCard}>
                <Feather
                  name="search"
                  size={14}
                  color={searchQuery ? "#E84855" : "rgba(255,255,255,0.28)"}
                />
                <TextInput
                  ref={searchInputRef}
                  style={styles.searchInput}
                  placeholder="Search places…"
                  placeholderTextColor="rgba(255,255,255,0.25)"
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
                  <TouchableOpacity
                    onPress={clearSearch}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Feather name="x" size={15} color="rgba(255,255,255,0.28)" />
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>

            {/* Search results dropdown */}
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
                        <Feather name="map-pin" size={10} color="#E84855" />
                      </View>
                      <View style={{ flex: 1 }}>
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

            {/* Selected place banner */}
            {searchedPlace && !pendingCoord && (
              <View style={styles.selectedBanner}>
                <Feather name="map-pin" size={12} color="#E84855" />
                <Text style={styles.selectedName} numberOfLines={1}>
                  {searchedPlace.name}
                </Text>
                <TouchableOpacity
                  style={styles.pinHereBtn}
                  onPress={handlePinSearchedPlace}
                  activeOpacity={0.85}
                  disabled={atLimit}
                >
                  <Text style={styles.pinHereText}>
                    {atLimit ? "Limit reached" : "Pin here"}
                  </Text>
                  {!atLimit && <Feather name="arrow-right" size={11} color="#fff" />}
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* ── Empty-state floating animated label ── */}
          {waypoints.length === 0 && !pendingCoord && !searchedPlace && (
            <Animated.View
              style={[
                styles.emptyFloatLabel,
                { transform: [{ translateY: floatAnim }] },
              ]}
              pointerEvents="none"
            >
              <Text style={styles.emptyLine1}>DROP A PIN</Text>
              <Text style={styles.emptyLine2}>let's create this journey together</Text>
            </Animated.View>
          )}

          {/* ── Locate-me orb ── */}
          {Platform.OS !== "web" && (
            <TouchableOpacity
              style={styles.locateOrb}
              onPress={handleLocateMe}
              activeOpacity={0.85}
            >
              <Feather name="navigation" size={17} color="#E84855" />
            </TouchableOpacity>
          )}

          {/* ── Ghost compose CTA (when pin placed, awaiting compose) ── */}
          {showGhostCta && (
            <View style={[styles.bottomArea, { paddingBottom }]}>
              <View style={styles.ghostCtaRow}>
                <TouchableOpacity
                  style={styles.ghostComposeCta}
                  onPress={handleGoToNewStop}
                  activeOpacity={0.9}
                >
                  <View style={styles.ghostCtaDot} />
                  <Text style={styles.ghostComposeText}>
                    {pendingTitle || "Leave something here"}
                  </Text>
                  <Feather name="arrow-right" size={14} color="#E84855" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.ghostDismissBtn}
                  onPress={clearPendingCoord}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Feather name="x" size={15} color="rgba(255,255,255,0.35)" />
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* ── Bottom strip — named stops + Atmosphere CTA ── */}
          {showBottomStrip && (
            <View style={[styles.bottomArea, { paddingBottom }]}>
              <View style={styles.bottomStrip}>
                {/* Stop names row */}
                <View style={styles.stopNamesRow}>
                  {waypoints.map((wp, i) => {
                    if (!wp.title) return null;
                    const color = STOP_COLORS[i] ?? "#E84855";
                    return (
                      <TouchableOpacity
                        key={wp.id}
                        style={styles.stopNameItem}
                        onPress={() => handleOpenEditStop(wp)}
                        activeOpacity={0.75}
                      >
                        <View style={[styles.stopDot, { backgroundColor: color }]}>
                          <Text style={styles.stopDotNum}>{i + 1}</Text>
                        </View>
                        <Text style={styles.stopNameText} numberOfLines={1}>
                          {wp.title}
                        </Text>
                        <Feather name="edit-2" size={10} color="rgba(255,255,255,0.25)" />
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Divider */}
                <View style={styles.stripDivider} />

                {/* Shape the Atmosphere CTA */}
                <TouchableOpacity
                  style={styles.atmosphereCta}
                  onPress={handleGoToSoundtrack}
                  activeOpacity={0.85}
                >
                  <Text style={styles.atmosphereCtaText}>Shape the Atmosphere</Text>
                  <Feather name="arrow-right" size={14} color="#E84855" />
                </TouchableOpacity>
              </View>
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0205" },
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },

  // ── Top overlay ────────────────────────────────────────────────────────────
  topOverlay: {
    position: "absolute",
    left: 14,
    right: 14,
    zIndex: 20,
    gap: 8,
  },

  // Floating title area — soft, no solid background
  titleArea: {
    paddingHorizontal: 4,
    paddingBottom: 2,
    gap: 3,
  },
  tourTitle: {
    fontSize: 26,
    fontFamily: "Caveat_600SemiBold",
    color: "rgba(255,255,255,0.88)",
    letterSpacing: 0.2,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  tourStatus: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: "rgba(232,72,85,0.65)",
    letterSpacing: 0.2,
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },

  // Search row
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  backOrb: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(8,1,4,0.86)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.1)",
    flexShrink: 0,
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  searchCard: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(8,1,4,0.86)",
    borderRadius: 21,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 9,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.1)",
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.88)",
    paddingVertical: 0,
  },

  // Search results
  resultsCard: {
    backgroundColor: "rgba(8,1,4,0.97)",
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.08)",
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 13,
    paddingVertical: 10,
    gap: 10,
  },
  resultRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.06)",
  },
  resultIcon: {
    width: 26,
    height: 26,
    borderRadius: 7,
    backgroundColor: "rgba(232,72,85,0.1)",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  resultPrimary: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.88)",
  },
  resultSecondary: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.38)",
    marginTop: 1,
  },

  // Selected place banner
  selectedBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(8,1,4,0.88)",
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 9,
    gap: 9,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(232,72,85,0.18)",
  },
  selectedName: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.85)",
  },
  pinHereBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#E84855",
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  pinHereText: { fontSize: 12, fontFamily: "Inter_600SemiBold", color: "#fff" },

  // ── Empty state floating label ─────────────────────────────────────────────
  emptyFloatLabel: {
    position: "absolute",
    top: "44%",
    alignSelf: "center",
    zIndex: 15,
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(8,1,4,0.82)",
    borderRadius: 20,
    paddingHorizontal: 22,
    paddingVertical: 16,
    borderWidth: 1,
    borderColor: "rgba(255,159,28,0.22)",
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  emptyLine1: {
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.4)",
    letterSpacing: 3,
  },
  emptyLine2: {
    fontSize: 22,
    fontFamily: "Caveat_400Regular",
    color: "#FF9F1C",
    lineHeight: 28,
  },

  // ── Locate-me orb ─────────────────────────────────────────────────────────
  locateOrb: {
    position: "absolute",
    right: 14,
    bottom: 210,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(8,1,4,0.88)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(232,72,85,0.28)",
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
    zIndex: 10,
  },

  // ── Bottom area (shared padding wrapper) ──────────────────────────────────
  bottomArea: {
    position: "absolute",
    bottom: 0,
    left: 14,
    right: 14,
    zIndex: 20,
  },

  // Ghost compose CTA
  ghostCtaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  ghostComposeCta: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(8,1,4,0.92)",
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: "rgba(232,72,85,0.38)",
    shadowColor: "#E84855",
    shadowOpacity: 0.18,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  ghostCtaDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#E84855",
    shadowColor: "#E84855",
    shadowOpacity: 0.8,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 0 },
  },
  ghostComposeText: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.85)",
  },
  ghostDismissBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(8,1,4,0.85)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.1)",
  },

  // ── Bottom glass strip ─────────────────────────────────────────────────────
  bottomStrip: {
    backgroundColor: "rgba(8,1,4,0.88)",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.28,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  stopNamesRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    gap: 10,
    flexWrap: "wrap",
  },
  stopNameItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  stopDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    shadowOpacity: 0.6,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
    elevation: 3,
  },
  stopDotNum: {
    fontSize: 11,
    fontFamily: "Inter_700Bold",
    color: "#fff",
    lineHeight: 14,
  },
  stopNameText: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.8)",
  },
  stripDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(255,255,255,0.07)",
    marginHorizontal: 16,
  },
  atmosphereCta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  atmosphereCtaText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.82)",
    letterSpacing: -0.2,
  },
});
