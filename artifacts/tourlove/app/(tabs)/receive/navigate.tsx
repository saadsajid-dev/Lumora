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
  Animated,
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
import MiniMap from "@/components/MiniMap";
import { useTour } from "@/context/TourContext";
import { useColors } from "@/hooks/useColors";
import { getMediaServingUrl } from "@/utils/uploadMedia";
import { generateMemoirHtml } from "@/utils/memoir";

type NavState = "navigating" | "revealed";

type LocalBlock = {
  id: string;
  type: "text" | "image" | "audio" | "video";
  text?: string;
  url?: string;
};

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

function getEffectiveStoryBlocks(wp: Waypoint): LocalBlock[] {
  const stored = wp.storyBlocks as LocalBlock[] | null | undefined;
  if (stored && stored.length > 0) {
    return stored.map((b) => ({
      id: b.id,
      type: b.type as "text" | "image" | "audio" | "video",
      text: b.text,
      url: b.url,
    }));
  }
  const result: LocalBlock[] = [];
  if (wp.message) result.push({ id: "text-0", type: "text", text: wp.message });
  const atts =
    wp.mediaAttachments && wp.mediaAttachments.length > 0
      ? wp.mediaAttachments
      : wp.mediaUrl && wp.mediaType
      ? [{ url: wp.mediaUrl, type: wp.mediaType }]
      : [];
  for (const att of atts) {
    const type = att.type === "photo" ? "image" : (att.type as "audio" | "video");
    result.push({ id: att.url, type, url: att.url });
  }
  if (result.length === 0) result.push({ id: "empty", type: "text", text: "" });
  return result;
}

// ─── Audio player ────────────────────────────────────────────────────────────
function AudioPlayer({ url }: { url: string }) {
  const colors = useColors();
  const [sound, setSound] = useState<Audio.Sound | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      sound?.unloadAsync().catch(() => {});
    };
  }, [sound]);

  async function togglePlay() {
    if (isPlaying) {
      await sound?.pauseAsync();
      setIsPlaying(false);
      return;
    }
    try {
      setIsLoading(true);
      setErrorMsg(null);
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
        staysActiveInBackground: false,
      });
      if (!sound) {
        const { sound: s } = await Audio.Sound.createAsync(
          { uri: url },
          { shouldPlay: true },
          (status) => {
            if (!status.isLoaded) {
              if (status.error) setErrorMsg("Playback error");
              setIsPlaying(false);
              return;
            }
            if (status.didJustFinish) setIsPlaying(false);
          }
        );
        setSound(s);
      } else {
        await sound.playAsync();
      }
      setIsPlaying(true);
    } catch {
      setErrorMsg("Could not play audio");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <TouchableOpacity
      style={[styles.audioPlayer, { backgroundColor: "#FFF0EE" }]}
      onPress={togglePlay}
      activeOpacity={0.85}
      disabled={isLoading}
    >
      {isLoading ? (
        <ActivityIndicator size="small" color="#E84855" />
      ) : (
        <Feather
          name={isPlaying ? "pause-circle" : "play-circle"}
          size={32}
          color={errorMsg ? "#999" : "#E84855"}
        />
      )}
      <View style={{ flex: 1 }}>
        <Text style={[styles.audioPlayerLabel, { color: errorMsg ? "#999" : "#E84855" }]}>
          {errorMsg ?? "Voice memory"}
        </Text>
        <Text style={styles.audioPlayerSub}>
          {isPlaying ? "Playing..." : "Tap to listen"}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

// ─── Video player ─────────────────────────────────────────────────────────────
function VideoPlayer({ url }: { url: string }) {
  return (
    <View style={styles.videoContainer}>
      <Video
        source={{ uri: url }}
        style={styles.videoPlayer}
        useNativeControls
        resizeMode={ResizeMode.CONTAIN}
        isLooping={false}
        shouldPlay={false}
      />
    </View>
  );
}

// ─── Story block card ─────────────────────────────────────────────────────────
function StoryBlockCard({ block, creatorName }: { block: LocalBlock; creatorName: string }) {
  const colors = useColors();
  const url = block.url ? getMediaServingUrl(block.url) : null;

  if (block.type === "text") {
    return (
      <LinearGradient colors={["#FFF5F0", "#FFFAF8"]} style={styles.textCard}>
        <Feather name="edit-3" size={22} color="#E84855" style={{ opacity: 0.4 }} />
        <Text style={[styles.textCardContent, { color: colors.foreground }]}>
          {block.text || "…"}
        </Text>
        <Text style={styles.textCardFrom}>— {creatorName}</Text>
      </LinearGradient>
    );
  }

  if (block.type === "image" && url) {
    return (
      <View style={styles.imageCard}>
        <Image
          source={{ uri: url }}
          style={styles.imageCardPhoto}
          resizeMode="cover"
        />
      </View>
    );
  }

  if (block.type === "audio" && url) {
    return <AudioPlayer url={url} />;
  }

  if (block.type === "video" && url) {
    return <VideoPlayer url={url} />;
  }

  return (
    <View style={[styles.emptyCard, { backgroundColor: colors.secondary }]}>
      <Text style={{ color: colors.mutedForeground, fontSize: 14 }}>No content</Text>
    </View>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────
export default function NavigateScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { receivedTour } = useTour();

  const [waypointIndex, setWaypointIndex] = useState(0);
  const [navState, setNavState] = useState<NavState>("navigating");
  const [blockIndex, setBlockIndex] = useState(0);
  const [isComplete, setIsComplete] = useState(false);
  const [generatingMemoir, setGeneratingMemoir] = useState(false);

  const [currentPos, setCurrentPos] = useState<{ lat: number; lng: number } | null>(null);
  const [heading, setHeading] = useState(0);
  const [locationGranted, setLocationGranted] = useState<boolean | null>(null);

  const blockFadeAnim = useRef(new Animated.Value(1)).current;
  const posWatcher = useRef<Location.LocationSubscription | null>(null);
  const headingWatcher = useRef<Location.LocationSubscription | null>(null);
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
      if (status !== "granted") { setLocationGranted(false); return; }
      setLocationGranted(true);

      posWatcher.current = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 1000, distanceInterval: 2 },
        (loc) => {
          if (!active) return;
          const newPos = { lat: loc.coords.latitude, lng: loc.coords.longitude };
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
          No memory loaded. Please go back and enter a code.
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
        dialogTitle: `${receivedTour!.title} — Memory`,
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
        style={[styles.completeContainer, { paddingTop: paddingTop + 24, paddingBottom }]}
      >
        <View style={styles.completeContent}>
          <View style={[styles.completeIconBg, { backgroundColor: "#FFF0EE" }]}>
            <Feather name="heart" size={52} color={colors.primary} />
          </View>
          <Text style={[styles.completeTitle, { color: colors.foreground }]}>
            Journey Complete
          </Text>
          <Text style={[styles.completeSub, { color: colors.mutedForeground }]}>
            You've experienced all {sortedWaypoints.length} memories in{" "}
            <Text style={{ fontFamily: "Inter_600SemiBold", color: colors.foreground }}>
              {receivedTour.title}
            </Text>
            {" "}— crafted with love by{" "}
            <Text style={{ fontFamily: "Inter_600SemiBold", color: colors.foreground }}>
              {receivedTour.creatorName}
            </Text>
          </Text>
          <View style={[styles.completeDivider, { backgroundColor: colors.border }]} />
          <ScrollView style={styles.summaryScroll} showsVerticalScrollIndicator={false}>
            {sortedWaypoints.map((wp, i) => {
              const blocks = getEffectiveStoryBlocks(wp);
              return (
                <View key={wp.id} style={styles.summaryRow}>
                  <View style={[styles.summaryDot, { backgroundColor: colors.primary }]} />
                  <Text style={[styles.summaryTitle, { color: colors.foreground }]}>
                    {i + 1}. {wp.title}
                  </Text>
                  <Text style={[styles.summaryCount, { color: colors.mutedForeground }]}>
                    {blocks.length}
                  </Text>
                </View>
              );
            })}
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
                <Text style={styles.memoirButtonText}>Save as Memoir</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.doneButton, { borderColor: colors.border }]}
            onPress={() => { router.dismissAll(); router.replace("/(tabs)"); }}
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

  const storyBlocks = getEffectiveStoryBlocks(currentWaypoint);
  const currentBlock = storyBlocks[blockIndex] ?? storyBlocks[0];
  const isLastBlock = blockIndex === storyBlocks.length - 1;
  const isLastWaypoint = waypointIndex === sortedWaypoints.length - 1;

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

  function handleArrived() {
    blockFadeAnim.setValue(0);
    setBlockIndex(0);
    setNavState("revealed");
    Animated.timing(blockFadeAnim, {
      toValue: 1,
      duration: 600,
      useNativeDriver: true,
    }).start();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }

  function handleNext() {
    if (isLastWaypoint) {
      setIsComplete(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      setWaypointIndex((i) => i + 1);
      setNavState("navigating");
      setBlockIndex(0);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
  }

  function handleBlockNext() {
    if (isLastBlock) {
      handleNext();
      return;
    }
    Animated.timing(blockFadeAnim, {
      toValue: 0,
      duration: 200,
      useNativeDriver: true,
    }).start(() => {
      setBlockIndex((i) => i + 1);
      Animated.timing(blockFadeAnim, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }).start();
    });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }

  const nextLabel = isLastBlock
    ? isLastWaypoint
      ? "Complete Journey"
      : "Next Stop"
    : "Next";
  const nextIcon: React.ComponentProps<typeof Feather>["name"] = isLastBlock
    ? isLastWaypoint
      ? "heart"
      : "map-pin"
    : "arrow-right";

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: paddingTop + 12 }]}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Feather name="x" size={22} color={colors.mutedForeground} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={[styles.headerTitle, { color: colors.foreground }]} numberOfLines={1}>
            {receivedTour.title}
          </Text>
          <Text style={[styles.headerSub, { color: colors.mutedForeground }]}>
            Memory {waypointIndex + 1} of {sortedWaypoints.length}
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
                  width: i === waypointIndex ? 16 : 8,
                },
              ]}
            />
          ))}
        </View>
      </View>

      {/* Body */}
      {navState === "navigating" ? (
        <View style={styles.navBody}>
          {/* Mini map */}
          {locationGranted === true && (
            <MiniMap
              currentPos={currentPos}
              target={{ latitude: currentWaypoint.latitude, longitude: currentWaypoint.longitude }}
              style={styles.miniMap}
            />
          )}

          <View style={styles.waypointLabel}>
            <Text style={[styles.headingTo, { color: colors.mutedForeground }]}>Heading to</Text>
            <Text style={[styles.waypointName, { color: colors.foreground }]} numberOfLines={2}>
              {currentWaypoint.title}
            </Text>
          </View>

          {locationGranted === false ? (
            <View style={styles.locationDenied}>
              <Feather name="map-pin" size={36} color={colors.mutedForeground} />
              <Text style={[styles.locationDeniedText, { color: colors.mutedForeground }]}>
                Location access is required to navigate. Enable it in Settings.
              </Text>
            </View>
          ) : locationGranted === null ? (
            <View style={styles.center}>
              <ActivityIndicator color={colors.primary} size="large" />
              <Text style={[styles.loadingText, { color: colors.mutedForeground }]}>
                Finding your location…
              </Text>
            </View>
          ) : (
            <CompassArrow bearing={bearing} heading={heading} distance={distance} />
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
            <Text style={[styles.arrivedText, { color: isNearby ? "#fff" : colors.mutedForeground }]}>
              {isNearby ? "I'm Here!" : "Get closer to unlock"}
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={[styles.revealBody, { paddingBottom }]}>
          {/* Stop title */}
          <View style={styles.revealHeader}>
            <Text style={[styles.revealStopTitle, { color: colors.foreground }]} numberOfLines={1}>
              {currentWaypoint.title}
            </Text>
            {/* Block progress dots */}
            {storyBlocks.length > 1 && (
              <View style={styles.blockProgressRow}>
                {storyBlocks.map((_, i) => (
                  <View
                    key={i}
                    style={[
                      styles.blockProgressDot,
                      {
                        backgroundColor: i <= blockIndex ? colors.primary : colors.border,
                        width: i === blockIndex ? 20 : 8,
                      },
                    ]}
                  />
                ))}
              </View>
            )}
          </View>

          {/* Animated block card */}
          <Animated.View style={[styles.blockCardWrapper, { opacity: blockFadeAnim }]}>
            <StoryBlockCard block={currentBlock} creatorName={receivedTour.creatorName} />
          </Animated.View>

          {/* Next button */}
          <TouchableOpacity
            style={[styles.nextBlockButton, { backgroundColor: colors.primary, shadowColor: colors.primary }]}
            onPress={handleBlockNext}
            activeOpacity={0.85}
          >
            <Text style={styles.nextBlockText}>{nextLabel}</Text>
            <Feather name={nextIcon} size={20} color="#fff" />
          </TouchableOpacity>
        </View>
      )}

      {/* Footer (only in nav state) */}
      {navState === "navigating" && (
        <View style={[styles.footer, { paddingBottom }]}>
          <Text style={[styles.fromText, { color: colors.mutedForeground }]}>
            A memory crafted by {receivedTour.creatorName}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 12,
    gap: 6,
  },
  backButton: { alignSelf: "flex-start" },
  headerCenter: { gap: 2 },
  headerTitle: { fontSize: 20, fontFamily: "Inter_700Bold" },
  headerSub: { fontSize: 13, fontFamily: "Inter_400Regular" },
  progressDots: { flexDirection: "row", gap: 5, alignItems: "center" },
  dot: { height: 8, borderRadius: 4 },

  // Navigation state
  navBody: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    gap: 20,
  },
  miniMap: {
    width: "100%",
    borderRadius: 16,
    overflow: "hidden",
    height: 180,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  waypointLabel: { alignItems: "center", gap: 4 },
  headingTo: { fontSize: 13, fontFamily: "Inter_400Regular", textTransform: "uppercase", letterSpacing: 1 },
  waypointName: { fontSize: 22, fontFamily: "Inter_700Bold", textAlign: "center" },
  locationDenied: { alignItems: "center", gap: 12, padding: 24 },
  locationDeniedText: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 22,
    maxWidth: 280,
  },
  loadingText: { fontSize: 15, fontFamily: "Inter_400Regular" },
  arrivedButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
    paddingVertical: 18,
    paddingHorizontal: 32,
    gap: 8,
    width: "100%",
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  arrivedText: { fontSize: 17, fontFamily: "Inter_600SemiBold" },

  // Reveal state
  revealBody: {
    flex: 1,
    paddingHorizontal: 20,
    gap: 16,
  },
  revealHeader: { gap: 8 },
  revealStopTitle: { fontSize: 22, fontFamily: "Inter_700Bold" },
  blockProgressRow: { flexDirection: "row", gap: 5, alignItems: "center" },
  blockProgressDot: { height: 8, borderRadius: 4 },
  blockCardWrapper: {
    flex: 1,
    justifyContent: "center",
  },

  // Story block cards
  textCard: {
    borderRadius: 20,
    padding: 28,
    gap: 16,
    alignItems: "center",
    shadowColor: "#E84855",
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  textCardContent: {
    fontSize: 20,
    fontFamily: "Inter_400Regular",
    lineHeight: 30,
    textAlign: "center",
  },
  textCardFrom: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: "#C98989",
  },
  imageCard: {
    borderRadius: 20,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
    backgroundColor: "#fff",
    padding: 10,
    paddingBottom: 32,
  },
  imageCardPhoto: {
    width: "100%",
    height: 260,
    borderRadius: 14,
  },
  videoContainer: {
    width: "100%",
    height: 240,
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: "#000",
  },
  videoPlayer: { width: "100%", height: "100%" },
  audioPlayer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderRadius: 20,
    padding: 20,
  },
  audioPlayerLabel: {
    fontSize: 17,
    fontFamily: "Inter_600SemiBold",
  },
  audioPlayerSub: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: "#C98989",
    marginTop: 2,
  },
  emptyCard: {
    height: 120,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },

  nextBlockButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
    paddingVertical: 18,
    gap: 8,
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  nextBlockText: { fontSize: 17, fontFamily: "Inter_600SemiBold", color: "#fff" },

  footer: { alignItems: "center", paddingHorizontal: 24 },
  fromText: { fontSize: 13, fontFamily: "Inter_400Regular" },
  errorText: { fontSize: 15, fontFamily: "Inter_400Regular", textAlign: "center" },
  backLink: { fontSize: 15, fontFamily: "Inter_600SemiBold", marginTop: 8 },

  // Completion screen
  completeContainer: { flex: 1, paddingHorizontal: 24 },
  completeContent: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
  },
  completeIconBg: {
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
  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 5,
  },
  summaryDot: { width: 8, height: 8, borderRadius: 4, flexShrink: 0 },
  summaryTitle: { fontSize: 15, fontFamily: "Inter_500Medium", flex: 1 },
  summaryCount: { fontSize: 12, fontFamily: "Inter_400Regular" },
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
