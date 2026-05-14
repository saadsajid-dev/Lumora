import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { router } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Audio, Video, ResizeMode } from "expo-av";
import type { Waypoint } from "@workspace/api-client-react";

import { CompassArrow } from "@/components/CompassArrow";
import { useTour } from "@/context/TourContext";
import { useColors } from "@/hooks/useColors";
import { getMediaServingUrl } from "@/utils/uploadMedia";
import { generateMemoirHtml } from "@/utils/memoir";

type NavState = "navigating" | "revealed";

function calculateBearing(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): number {
  const dLon = ((to.lng - from.lng) * Math.PI) / 180;
  const lat1 = (from.lat * Math.PI) / 180;
  const lat2 = (to.lat * Math.PI) / 180;
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function calculateDistance(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): number {
  const R = 6371000;
  const phi1 = (from.lat * Math.PI) / 180;
  const phi2 = (to.lat * Math.PI) / 180;
  const dphi = ((to.lat - from.lat) * Math.PI) / 180;
  const dlambda = ((to.lng - from.lng) * Math.PI) / 180;
  const a =
    Math.sin(dphi / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dlambda / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// --- Media renderer inside reveal card ---
function RevealMedia({ waypoint }: { waypoint: Waypoint }) {
  const colors = useColors();
  const [sound, setSound] = useState<Audio.Sound | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    return () => {
      sound?.unloadAsync();
    };
  }, [sound]);

  if (!waypoint.mediaUrl || !waypoint.mediaType) return null;

  const url = getMediaServingUrl(waypoint.mediaUrl);

  if (waypoint.mediaType === "photo") {
    return (
      <Image
        source={{ uri: url }}
        style={styles.revealPhoto}
        resizeMode="cover"
      />
    );
  }

  if (waypoint.mediaType === "audio") {
    async function togglePlay() {
      if (isPlaying) {
        await sound?.pauseAsync();
        setIsPlaying(false);
        return;
      }
      if (!sound) {
        const { sound: s } = await Audio.Sound.createAsync(
          { uri: url },
          {},
          (status) => {
            if (!status.isLoaded || status.didJustFinish) setIsPlaying(false);
          }
        );
        setSound(s);
        await s.playAsync();
      } else {
        await sound.playAsync();
      }
      setIsPlaying(true);
    }

    return (
      <TouchableOpacity
        style={[styles.audioPlayer, { backgroundColor: colors.secondary }]}
        onPress={togglePlay}
        activeOpacity={0.85}
      >
        <Feather
          name={isPlaying ? "pause-circle" : "play-circle"}
          size={28}
          color={colors.primary}
        />
        <Text style={[styles.audioPlayerText, { color: colors.primary }]}>
          {isPlaying ? "Pause audio message" : "Play audio message"}
        </Text>
      </TouchableOpacity>
    );
  }

  if (waypoint.mediaType === "video") {
    return (
      <View style={styles.videoContainer}>
        <Video
          source={{ uri: url }}
          style={styles.revealVideo}
          useNativeControls
          resizeMode={ResizeMode.CONTAIN}
          isLooping={false}
        />
      </View>
    );
  }

  return null;
}

export default function NavigateScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { receivedTour } = useTour();

  const [waypointIndex, setWaypointIndex] = useState(0);
  const [navState, setNavState] = useState<NavState>("navigating");
  const [isComplete, setIsComplete] = useState(false);
  const [generatingMemoir, setGeneratingMemoir] = useState(false);

  const [currentPos, setCurrentPos] = useState<{ lat: number; lng: number } | null>(null);
  const [heading, setHeading] = useState(0);
  const [locationGranted, setLocationGranted] = useState<boolean | null>(null);

  const posWatcher = useRef<Location.LocationSubscription | null>(null);
  const headingWatcher = useRef<Location.LocationSubscription | null>(null);

  // GPS trail tracking
  const routeCoordsRef = useRef<Array<{ lat: number; lng: number }>>([]);
  const totalDistanceRef = useRef(0);
  const lastPosRef = useRef<{ lat: number; lng: number } | null>(null);

  const paddingTop = Platform.OS === "web" ? 67 : insets.top;
  const paddingBottom = Platform.OS === "web" ? 34 : insets.bottom + 16;

  useEffect(() => {
    if (Platform.OS === "web") {
      setLocationGranted(false);
      return;
    }

    let active = true;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (!active) return;
      if (status !== "granted") {
        setLocationGranted(false);
        return;
      }
      setLocationGranted(true);

      posWatcher.current = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 1000,
          distanceInterval: 2,
        },
        (loc) => {
          if (!active) return;
          const newPos = {
            lat: loc.coords.latitude,
            lng: loc.coords.longitude,
          };
          // Accumulate trail
          if (lastPosRef.current) {
            totalDistanceRef.current += calculateDistance(lastPosRef.current, newPos);
          }
          lastPosRef.current = newPos;
          routeCoordsRef.current.push(newPos);
          setCurrentPos(newPos);
        }
      );

      headingWatcher.current = await Location.watchHeadingAsync((hdg) => {
        if (!active) return;
        setHeading(hdg.trueHeading >= 0 ? hdg.trueHeading : hdg.magHeading);
      });
    })();

    return () => {
      active = false;
      posWatcher.current?.remove();
      headingWatcher.current?.remove();
    };
  }, []);

  if (!receivedTour) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={[styles.errorText, { color: colors.mutedForeground }]}>
          No tour loaded. Please go back and enter a code.
        </Text>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={[styles.backLink, { color: colors.primary }]}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const sortedWaypoints: Waypoint[] = [...receivedTour.waypoints].sort(
    (a, b) => a.orderIndex - b.orderIndex
  );

  async function handleSaveMemoir() {
    try {
      setGeneratingMemoir(true);
      const html = generateMemoirHtml({
        tour: receivedTour!,
        waypoints: sortedWaypoints,
        routeCoords: routeCoordsRef.current,
        totalDistanceMeters: totalDistanceRef.current,
      });
      const { uri } = await Print.printToFileAsync({ html, base64: false });
      await Sharing.shareAsync(uri, {
        mimeType: "application/pdf",
        dialogTitle: `${receivedTour!.title} — Tour Memoir`,
        UTI: "com.adobe.pdf",
      });
    } catch {
      Alert.alert("Error", "Could not create your memoir. Please try again.");
    } finally {
      setGeneratingMemoir(false);
    }
  }

  if (isComplete) {
    return (
      <LinearGradient
        colors={["#FFE0E4", "#FFF9F8"]}
        style={[styles.completeContainer, { paddingTop: paddingTop + 20, paddingBottom }]}
      >
        <View style={styles.completeContent}>
          <View style={[styles.completeIcon, { backgroundColor: "#FFF0EE" }]}>
            <Feather name="heart" size={52} color={colors.primary} />
          </View>
          <Text style={[styles.completeTitle, { color: colors.foreground }]}>
            Tour Complete!
          </Text>
          <Text style={[styles.completeSub, { color: colors.mutedForeground }]}>
            You've experienced all {sortedWaypoints.length} stops of{" "}
            <Text style={{ fontFamily: "Inter_600SemiBold", color: colors.foreground }}>
              {receivedTour.title}
            </Text>{" "}
            — a journey crafted by{" "}
            <Text style={{ fontFamily: "Inter_600SemiBold", color: colors.foreground }}>
              {receivedTour.creatorName}
            </Text>{" "}
            just for you.
          </Text>
          <View style={[styles.completeDivider, { backgroundColor: colors.border }]} />
          <ScrollView
            style={styles.summaryScroll}
            showsVerticalScrollIndicator={false}
          >
            {sortedWaypoints.map((wp, i) => (
              <View key={wp.id} style={styles.summaryRow}>
                <View style={[styles.summaryDot, { backgroundColor: colors.primary }]} />
                <Text style={[styles.summaryTitle, { color: colors.foreground }]}>
                  {i + 1}. {wp.title}
                </Text>
                {wp.mediaType === "photo" && (
                  <Feather name="camera" size={13} color={colors.mutedForeground} />
                )}
                {wp.mediaType === "audio" && (
                  <Feather name="mic" size={13} color={colors.mutedForeground} />
                )}
                {wp.mediaType === "video" && (
                  <Feather name="video" size={13} color={colors.mutedForeground} />
                )}
              </View>
            ))}
          </ScrollView>
        </View>

        <View style={styles.completeButtons}>
          <TouchableOpacity
            style={[styles.memoirButton, { backgroundColor: colors.primary }]}
            onPress={handleSaveMemoir}
            disabled={generatingMemoir}
            activeOpacity={0.85}
          >
            {generatingMemoir ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Feather name="book-open" size={18} color="#fff" />
                <Text style={styles.memoirButtonText}>Save Tour Memoir</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.doneButton, { borderColor: colors.border }]}
            onPress={() => {
              router.dismissAll();
              router.replace("/(tabs)");
            }}
            activeOpacity={0.85}
          >
            <Text style={[styles.doneText, { color: colors.mutedForeground }]}>
              Back to Home
            </Text>
          </TouchableOpacity>
        </View>
      </LinearGradient>
    );
  }

  const currentWaypoint = sortedWaypoints[waypointIndex];
  if (!currentWaypoint) return null;

  const bearing = currentPos
    ? calculateBearing(currentPos, {
        lat: currentWaypoint.latitude,
        lng: currentWaypoint.longitude,
      })
    : 0;

  const distance = currentPos
    ? calculateDistance(currentPos, {
        lat: currentWaypoint.latitude,
        lng: currentWaypoint.longitude,
      })
    : null;

  const isNearby = distance !== null && distance < 50;
  const isLastWaypoint = waypointIndex === sortedWaypoints.length - 1;

  function handleArrived() {
    setNavState("revealed");
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }

  function handleNext() {
    if (isLastWaypoint) {
      setIsComplete(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      setWaypointIndex((i) => i + 1);
      setNavState("navigating");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: paddingTop + 16 }]}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Feather name="x" size={22} color={colors.mutedForeground} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={[styles.headerTitle, { color: colors.foreground }]} numberOfLines={1}>
            {receivedTour.title}
          </Text>
          <Text style={[styles.headerSub, { color: colors.mutedForeground }]}>
            Stop {waypointIndex + 1} of {sortedWaypoints.length}
          </Text>
        </View>
        <View style={styles.progressDots}>
          {sortedWaypoints.map((_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                {
                  backgroundColor:
                    i < waypointIndex
                      ? colors.success
                      : i === waypointIndex
                      ? colors.primary
                      : colors.border,
                },
              ]}
            />
          ))}
        </View>
      </View>

      <View style={styles.body}>
        {navState === "navigating" ? (
          <>
            <View style={styles.waypointLabel}>
              <Text style={[styles.waypointNum, { color: colors.mutedForeground }]}>
                Heading to
              </Text>
              <Text style={[styles.waypointName, { color: colors.foreground }]}>
                {currentWaypoint.title}
              </Text>
            </View>

            {locationGranted === false ? (
              <View style={styles.locationDenied}>
                <Feather name="map-pin" size={40} color={colors.mutedForeground} />
                <Text style={[styles.locationDeniedText, { color: colors.mutedForeground }]}>
                  Location access needed to navigate. Please enable it in your device settings.
                </Text>
              </View>
            ) : locationGranted === null ? (
              <View style={styles.center}>
                <ActivityIndicator color={colors.primary} size="large" />
                <Text style={[styles.loadingText, { color: colors.mutedForeground }]}>
                  Getting your location...
                </Text>
              </View>
            ) : (
              <CompassArrow
                bearing={bearing}
                heading={heading}
                distance={distance}
              />
            )}

            <TouchableOpacity
              style={[
                styles.arrivedButton,
                {
                  backgroundColor: isNearby ? colors.primary : colors.muted,
                  shadowColor: colors.primary,
                },
              ]}
              onPress={handleArrived}
              disabled={!isNearby}
              activeOpacity={0.85}
            >
              <Feather
                name="map-pin"
                size={20}
                color={isNearby ? "#fff" : colors.mutedForeground}
              />
              <Text
                style={[
                  styles.arrivedText,
                  { color: isNearby ? "#fff" : colors.mutedForeground },
                ]}
              >
                {isNearby ? "I'm Here!" : "Get closer to unlock"}
              </Text>
            </TouchableOpacity>
          </>
        ) : (
          <ScrollView
            style={styles.revealScroll}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.revealScrollContent}
          >
            <View
              style={[
                styles.revealCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <LinearGradient
                colors={["#FFE0E4", "#FFF9F8"]}
                style={styles.revealGradient}
              >
                <Feather name="gift" size={32} color={colors.primary} />
                <Text
                  style={[styles.revealWaypointTitle, { color: colors.foreground }]}
                >
                  {currentWaypoint.title}
                </Text>
                <View style={[styles.revealDivider, { backgroundColor: colors.border }]} />
                <Text style={[styles.revealMessage, { color: colors.foreground }]}>
                  {currentWaypoint.message || "A special moment, just for you."}
                </Text>
                <RevealMedia waypoint={currentWaypoint} />
                <Text style={[styles.revealFrom, { color: colors.mutedForeground }]}>
                  — {receivedTour.creatorName}
                </Text>
              </LinearGradient>
            </View>

            <TouchableOpacity
              style={[styles.nextButton, { backgroundColor: colors.primary }]}
              onPress={handleNext}
              activeOpacity={0.85}
            >
              <Text style={styles.nextText}>
                {isLastWaypoint ? "Finish Tour" : "Next Stop"}
              </Text>
              <Feather
                name={isLastWaypoint ? "check" : "arrow-right"}
                size={20}
                color="#fff"
              />
            </TouchableOpacity>
          </ScrollView>
        )}
      </View>

      <View style={[styles.footer, { paddingBottom }]}>
        <Text style={[styles.fromText, { color: colors.mutedForeground }]}>
          Made with love by {receivedTour.creatorName}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 16,
    gap: 8,
  },
  backButton: { alignSelf: "flex-start" },
  headerCenter: { gap: 2 },
  headerTitle: { fontSize: 20, fontFamily: "Inter_700Bold" },
  headerSub: { fontSize: 13, fontFamily: "Inter_400Regular" },
  progressDots: { flexDirection: "row", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  body: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    gap: 32,
  },
  waypointLabel: { alignItems: "center", gap: 4 },
  waypointNum: { fontSize: 14, fontFamily: "Inter_400Regular" },
  waypointName: { fontSize: 22, fontFamily: "Inter_700Bold", textAlign: "center" },
  locationDenied: { alignItems: "center", gap: 12, padding: 24 },
  locationDeniedText: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 22,
  },
  loadingText: { fontSize: 15, fontFamily: "Inter_400Regular" },
  arrivedButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 32,
    gap: 8,
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
    width: "100%",
  },
  arrivedText: { fontSize: 17, fontFamily: "Inter_600SemiBold" },
  revealScroll: { width: "100%" },
  revealScrollContent: { gap: 16, paddingBottom: 8 },
  revealCard: {
    borderRadius: 20,
    borderWidth: 1.5,
    overflow: "hidden",
  },
  revealGradient: {
    padding: 24,
    gap: 12,
    alignItems: "center",
  },
  revealWaypointTitle: { fontSize: 22, fontFamily: "Inter_700Bold", textAlign: "center" },
  revealDivider: { height: 1, width: "100%" },
  revealMessage: {
    fontSize: 17,
    fontFamily: "Inter_400Regular",
    lineHeight: 26,
    textAlign: "center",
  },
  revealPhoto: {
    width: "100%",
    height: 200,
    borderRadius: 12,
    marginTop: 4,
  },
  videoContainer: {
    width: "100%",
    marginTop: 4,
    borderRadius: 12,
    overflow: "hidden",
  },
  revealVideo: {
    width: "100%",
    height: 200,
  },
  audioPlayer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
    marginTop: 4,
    width: "100%",
  },
  audioPlayerText: {
    fontSize: 15,
    fontFamily: "Inter_500Medium",
  },
  revealFrom: { fontSize: 14, fontFamily: "Inter_500Medium" },
  nextButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    paddingVertical: 16,
    gap: 8,
  },
  nextText: { fontSize: 17, fontFamily: "Inter_600SemiBold", color: "#fff" },
  footer: { alignItems: "center", paddingHorizontal: 24 },
  fromText: { fontSize: 13, fontFamily: "Inter_400Regular" },
  errorText: { fontSize: 15, fontFamily: "Inter_400Regular", textAlign: "center" },
  backLink: { fontSize: 15, fontFamily: "Inter_600SemiBold", marginTop: 8 },
  // Completion screen
  completeContainer: { flex: 1, paddingHorizontal: 24 },
  completeContent: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16 },
  completeIcon: {
    width: 104,
    height: 104,
    borderRadius: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  completeTitle: { fontSize: 30, fontFamily: "Inter_700Bold" },
  completeSub: {
    fontSize: 16,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 24,
    maxWidth: 300,
  },
  completeDivider: { height: 1, width: "80%" },
  summaryScroll: { maxHeight: 160, width: "100%" },
  summaryRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 },
  summaryDot: { width: 8, height: 8, borderRadius: 4, flexShrink: 0 },
  summaryTitle: { fontSize: 15, fontFamily: "Inter_500Medium", flex: 1 },
  completeButtons: { gap: 10, marginTop: 16 },
  memoirButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 16,
    paddingVertical: 16,
    minHeight: 52,
  },
  memoirButtonText: { fontSize: 17, fontFamily: "Inter_600SemiBold", color: "#fff" },
  doneButton: {
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
  },
  doneText: { fontSize: 16, fontFamily: "Inter_500Medium" },
});
