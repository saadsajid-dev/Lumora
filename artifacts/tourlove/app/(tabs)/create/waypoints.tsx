import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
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

  // Floating animation for the empty-state label
  const floatAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, { toValue: -8, duration: 2600, useNativeDriver: true }),
        Animated.timing(floatAnim, { toValue: 0,  duration: 2600, useNativeDriver: true }),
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
    if (!searchedPlace || waypoints.length >= MAX_STOPS) return;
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
  const atLimit = waypoints.length >= MAX_STOPS;

  const paddingBottom = Platform.OS === "web" ? 24 : insets.bottom + 8;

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

          {/* ── Unified dark glass header ── */}
          <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
            {/* Title row: back orb + memory name */}
            <View style={styles.headerTitleRow}>
              <TouchableOpacity
                style={styles.backBtn}
                onPress={() => router.back()}
                activeOpacity={0.8}
              >
                <Feather name="arrow-left" size={16} color="rgba(255,255,255,0.7)" />
              </TouchableOpacity>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {tour?.title ?? ""}
              </Text>
            </View>

            {/* Status line */}
            {tour && (
              <Text style={styles.headerStatus}>
                {waypoints.length === 0
                  ? "DRAFT"
                  : `DRAFT · ${waypoints.length} MOMENT${waypoints.length === 1 ? "" : "S"} PLACED`}
              </Text>
            )}

            {/* Search bar */}
            <View style={styles.searchBar}>
              <Feather
                name="search"
                size={14}
                color={searchQuery ? "#E84855" : "rgba(255,255,255,0.3)"}
              />
              <TextInput
                ref={searchInputRef}
                style={styles.searchInput}
                placeholder="Search places, landmarks…"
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
                  <Feather name="x" size={14} color="rgba(255,255,255,0.3)" />
                </TouchableOpacity>
              ) : null}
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

          {/* Header → map gradient fade */}
          <LinearGradient
            colors={["rgba(6,1,3,0.0)", "transparent"]}
            style={styles.headerFade}
            pointerEvents="none"
          />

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

          {/* ── Locate-me orb (right side, mid-map) ── */}
          {Platform.OS !== "web" && (
            <TouchableOpacity
              style={styles.locateOrb}
              onPress={handleLocateMe}
              activeOpacity={0.85}
            >
              <Feather name="navigation" size={16} color="#E84855" />
            </TouchableOpacity>
          )}

          {/* ── Ghost compose CTA (pin placed, not yet composed) ── */}
          {pendingCoord && (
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
                  <Feather name="arrow-right" size={13} color="#E84855" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.ghostDismissBtn}
                  onPress={clearPendingCoord}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Feather name="x" size={14} color="rgba(255,255,255,0.3)" />
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* ── Bottom glass memory strip ── */}
          {showBottomStrip && (
            <View style={[styles.bottomArea, { paddingBottom }]}>
              <View style={styles.bottomStrip}>
                {/* Stop indicators + names */}
                <View style={styles.stopRow}>
                  {waypoints.map((wp, i) => {
                    if (!wp.title) return null;
                    const color = STOP_COLORS[i] ?? "#E84855";
                    const isLast = i === namedWaypoints.length - 1;
                    return (
                      <React.Fragment key={wp.id}>
                        <TouchableOpacity
                          style={styles.stopItem}
                          onPress={() => handleOpenEditStop(wp)}
                          activeOpacity={0.7}
                        >
                          <View style={[styles.stopDot, { backgroundColor: color }]}>
                            <Text style={styles.stopDotNum}>{i + 1}</Text>
                          </View>
                          <Text style={styles.stopName} numberOfLines={1}>
                            {wp.title}
                          </Text>
                        </TouchableOpacity>
                        {!isLast && namedWaypoints.length > 1 && (
                          <Text style={styles.stopSep}>·</Text>
                        )}
                      </React.Fragment>
                    );
                  })}
                </View>

                {/* Atmosphere CTA */}
                <TouchableOpacity
                  style={styles.atmosphereCta}
                  onPress={handleGoToSoundtrack}
                  activeOpacity={0.85}
                >
                  <LinearGradient
                    colors={["rgba(232,72,85,0.08)", "rgba(232,72,85,0.04)"]}
                    style={styles.atmosphereCtaInner}
                  >
                    <Text style={styles.atmosphereCtaText}>Shape the Atmosphere</Text>
                    <Feather name="arrow-right" size={13} color="rgba(232,72,85,0.8)" />
                  </LinearGradient>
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
  container: { flex: 1, backgroundColor: "#06010a" },
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },

  // ── Unified dark glass header ──────────────────────────────────────────────
  header: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 30,
    backgroundColor: "rgba(6,1,3,0.92)",
    paddingHorizontal: 14,
    paddingBottom: 12,
    gap: 7,
  },
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.09)",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  headerTitle: {
    flex: 1,
    fontSize: 20,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.92)",
    letterSpacing: -0.4,
  },
  headerStatus: {
    paddingLeft: 46,
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
    color: "#E84855",
    letterSpacing: 1.6,
  },

  // Search bar — inside the header glass
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.07)",
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.08)",
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.88)",
    paddingVertical: 0,
  },

  // Header → map fade
  headerFade: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 28,
    zIndex: 29,
    top: 0, // will be offset by the header height dynamically, but as a subtle blend
  },

  // Search results
  resultsCard: {
    backgroundColor: "rgba(6,1,3,0.98)",
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.08)",
    shadowOpacity: 0.2,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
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
    width: 24,
    height: 24,
    borderRadius: 6,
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
    backgroundColor: "rgba(255,255,255,0.05)",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 9,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(232,72,85,0.18)",
  },
  selectedName: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.82)",
  },
  pinHereBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#E84855",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  pinHereText: { fontSize: 12, fontFamily: "Inter_600SemiBold", color: "#fff" },

  // ── Empty-state floating label ─────────────────────────────────────────────
  emptyFloatLabel: {
    position: "absolute",
    top: "44%",
    alignSelf: "center",
    zIndex: 20,
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(6,1,3,0.84)",
    borderRadius: 20,
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderWidth: 1,
    borderColor: "rgba(255,159,28,0.28)",
    shadowColor: "#000",
    shadowOpacity: 0.4,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  emptyLine1: {
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.38)",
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
    bottom: 200,
    zIndex: 20,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(6,1,3,0.9)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(232,72,85,0.3)",
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },

  // ── Bottom area wrapper ────────────────────────────────────────────────────
  bottomArea: {
    position: "absolute",
    bottom: 0,
    left: 14,
    right: 14,
    zIndex: 25,
  },

  // Ghost compose CTA
  ghostCtaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  ghostComposeCta: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(6,1,3,0.94)",
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: "rgba(232,72,85,0.35)",
    shadowColor: "#E84855",
    shadowOpacity: 0.15,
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
    shadowOpacity: 0.9,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 0 },
  },
  ghostComposeText: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.82)",
  },
  ghostDismissBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(6,1,3,0.9)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.09)",
  },

  // ── Bottom glass memory strip ──────────────────────────────────────────────
  bottomStrip: {
    backgroundColor: "rgba(6,1,3,0.9)",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },

  stopRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 13,
    paddingBottom: 11,
    gap: 8,
    flexWrap: "nowrap",
  },
  stopItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    flexShrink: 1,
    minWidth: 0,
  },
  stopDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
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
  stopName: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.78)",
    flexShrink: 1,
  },
  stopSep: {
    fontSize: 13,
    color: "rgba(255,255,255,0.22)",
    fontFamily: "Inter_400Regular",
    flexShrink: 0,
  },

  atmosphereCta: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.07)",
  },
  atmosphereCtaInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  atmosphereCtaText: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.8)",
    letterSpacing: -0.1,
  },
});
