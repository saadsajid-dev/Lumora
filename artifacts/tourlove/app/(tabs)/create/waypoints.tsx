import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Keyboard,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  useGetTour,
  useDeleteWaypoint,
  useUpdateWaypoint,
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
  const updateWaypoint = useUpdateWaypoint();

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
  const floatAnim = useRef(new Animated.Value(0)).current;
  const floatLoopRef = useRef<Animated.CompositeAnimation | null>(null);
  const { height: screenHeight } = useWindowDimensions();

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
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      };
      setInitialRegion(region);
      setUserLocation({ latitude: loc.coords.latitude, longitude: loc.coords.longitude });
      setFlyTo(region);
    })();
  }, []);

  // ─── Floating label animation ──────────────────────────────────────────────
  const hasPendingCoord = pendingCoord !== null;
  useEffect(() => {
    if (!hasPendingCoord) {
      floatLoopRef.current?.stop();
      floatLoopRef.current = null;
      floatAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: 1,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    floatLoopRef.current = loop;
    loop.start();
    return () => {
      loop.stop();
      floatLoopRef.current = null;
    };
  }, [hasPendingCoord]);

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
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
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
        setFlyTo({
          latitude: userLocation.latitude,
          longitude: userLocation.longitude,
          latitudeDelta: 0.01,
          longitudeDelta: 0.01,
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

  function handleWaypointPress(wp: Waypoint) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Alert.alert(wp.title, wp.locationRef || undefined, [
      { text: "Edit this stop", onPress: () => handleOpenEditStop(wp) },
      {
        text: "Remove stop",
        style: "destructive",
        onPress: () =>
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
  const canContinue = waypoints.length >= 1 && !pendingCoord;
  const atLimit = waypoints.length >= MAX_STOPS;

  const paddingBottom = Platform.OS === "web" ? 34 : insets.bottom + 16;

  const floatTranslateY = floatAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -6],
  });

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

          {/* ── Cinematic floating label (when pin placed, detached from map coords) ── */}
          {pendingCoord && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.pendingLabelCard,
                {
                  top: screenHeight * 0.3,
                  transform: [{ translateY: floatTranslateY }],
                },
              ]}
            >
              <Text style={styles.pendingLabelEyebrow}>YOU WERE HERE</Text>
              <View style={styles.pendingLabelRule} />
              <Text style={styles.pendingLabelScript}>
                leave something{"\n"}behind
              </Text>
            </Animated.View>
          )}

          {/* ── Floating top overlay: back + search ── */}
          <View style={[styles.topOverlay, { top: insets.top + 10 }]}>
            {/* Search row: back + input */}
            <View style={styles.searchRow}>
              <TouchableOpacity
                style={styles.backOrb}
                onPress={() => router.back()}
                activeOpacity={0.8}
              >
                <Feather name="arrow-left" size={17} color="rgba(255,255,255,0.7)" />
              </TouchableOpacity>

              <View style={styles.searchCard}>
                <Feather
                  name="search"
                  size={15}
                  color={searchQuery ? "#E84855" : "rgba(255,255,255,0.3)"}
                />
                <TextInput
                  ref={searchInputRef}
                  style={styles.searchInput}
                  placeholder="Search places…"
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
                  <TouchableOpacity
                    onPress={clearSearch}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Feather name="x-circle" size={15} color="rgba(255,255,255,0.3)" />
                  </TouchableOpacity>
                ) : null}
              </View>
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
                        <Feather name="map-pin" size={11} color="#E84855" />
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
                <Feather name="map-pin" size={13} color="#E84855" />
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
                    {atLimit ? "Limit reached" : "Pin Here"}
                  </Text>
                  {!atLimit && <Feather name="arrow-right" size={12} color="#fff" />}
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* ── Locate-me orb (bottom right of map) ── */}
          {Platform.OS !== "web" && (
            <TouchableOpacity
              style={[styles.locateOrb, { bottom: paddingBottom + 80 }]}
              onPress={handleLocateMe}
              activeOpacity={0.85}
            >
              <Feather name="navigation" size={18} color="#E84855" />
            </TouchableOpacity>
          )}

          {/* ── Floating bottom CTA ── */}
          <View style={[styles.ctaContainer, { paddingBottom }]}>
            {pendingCoord ? (
              /* Ghost note CTA — compose this pin */
              <View style={styles.ghostCtaRow}>
                <TouchableOpacity
                  style={styles.ghostComposeCta}
                  onPress={handleGoToNewStop}
                  activeOpacity={0.9}
                >
                  <Text style={styles.ghostComposeText}>
                    Compose this moment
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
            ) : (
              /* Main CTA — progress to soundtrack */
              <TouchableOpacity
                style={[
                  styles.mainCta,
                  {
                    backgroundColor: canContinue
                      ? "rgba(10,2,5,0.92)"
                      : "rgba(10,2,5,0.55)",
                    borderColor: canContinue
                      ? "rgba(232,72,85,0.35)"
                      : "rgba(255,255,255,0.08)",
                  },
                ]}
                onPress={canContinue ? handleGoToSoundtrack : undefined}
                disabled={!canContinue}
                activeOpacity={0.9}
              >
                <Text
                  style={[
                    styles.mainCtaText,
                    { color: canContinue ? "rgba(255,255,255,0.92)" : "rgba(255,255,255,0.3)" },
                  ]}
                >
                  {canContinue
                    ? "Shape the Atmosphere"
                    : waypoints.length === 0
                    ? "Place a moment first"
                    : "Composing…"}
                </Text>
                {canContinue && (
                  <Feather name="arrow-right" size={15} color="rgba(232,72,85,0.9)" />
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

  // Top overlay
  topOverlay: {
    position: "absolute",
    left: 12,
    right: 12,
    zIndex: 20,
    gap: 7,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  backOrb: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(10,2,5,0.85)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.1)",
    flexShrink: 0,
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  searchCard: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(10,2,5,0.88)",
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 9,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.1)",
    shadowOpacity: 0.1,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.9)",
    paddingVertical: 0,
  },

  // Search results
  resultsCard: {
    backgroundColor: "rgba(10,2,5,0.96)",
    borderRadius: 16,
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
  resultPrimary: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.9)",
  },
  resultSecondary: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.4)",
    marginTop: 1,
  },

  // Selected place banner
  selectedBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(10,2,5,0.88)",
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 10,
    gap: 9,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(232,72,85,0.2)",
  },
  selectedName: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.88)",
  },
  pinHereBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#E84855",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  pinHereText: { fontSize: 12, fontFamily: "Inter_600SemiBold", color: "#fff" },

  // Locate-me orb
  locateOrb: {
    position: "absolute",
    right: 14,
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "rgba(10,2,5,0.88)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(232,72,85,0.3)",
    shadowOpacity: 0.15,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
    zIndex: 10,
  },

  // Floating CTA (bottom)
  ctaContainer: {
    position: "absolute",
    bottom: 0,
    left: 16,
    right: 16,
    zIndex: 20,
  },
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
    backgroundColor: "rgba(10,2,5,0.9)",
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: "rgba(232,72,85,0.4)",
    shadowOpacity: 0.2,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    shadowColor: "#E84855",
    elevation: 5,
  },
  ghostCtaDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#E84855",
    shadowOpacity: 0.8,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
    shadowColor: "#E84855",
  },
  ghostComposeText: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.88)",
  },
  ghostDismissBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(10,2,5,0.85)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.1)",
  },
  mainCta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    borderRadius: 22,
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderWidth: 1,
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  // Pending coord floating cinematic label
  pendingLabelCard: {
    position: "absolute",
    alignSelf: "center",
    zIndex: 15,
    backgroundColor: "rgba(8,1,4,0.86)",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "rgba(232,72,85,0.22)",
    paddingHorizontal: 26,
    paddingVertical: 22,
    maxWidth: 260,
    shadowColor: "#E84855",
    shadowOpacity: 0.22,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
    alignItems: "flex-start",
  },
  pendingLabelEyebrow: {
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.32)",
    letterSpacing: 2.8,
    textTransform: "uppercase",
    marginBottom: 11,
  },
  pendingLabelRule: {
    width: 30,
    height: 1.5,
    backgroundColor: "rgba(232,72,85,0.48)",
    borderRadius: 1,
    marginBottom: 12,
  },
  pendingLabelScript: {
    fontSize: 30,
    fontFamily: "Caveat_600SemiBold",
    color: "rgba(232,72,85,0.88)",
    lineHeight: 36,
    letterSpacing: 0.3,
  },

  mainCtaText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: -0.2,
  },
});
