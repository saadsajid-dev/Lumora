/**
 * Reopen screen — launched when the user taps a previously-received journey
 * from their library. Fetches the full tour by code (no code entry needed),
 * loads it into TourContext, then replaces itself with the navigate screen.
 */
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useRef } from "react";
import {
  Animated,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  useGetTourByCode,
  getGetTourByCodeQueryKey,
} from "@workspace/api-client-react";
import { useTour } from "@/context/TourContext";

const CORAL = "#E84855";

export default function ReopenScreen() {
  const insets = useSafeAreaInsets();
  const { setReceivedTour } = useTour();
  const { code, title, recap, dest } = useLocalSearchParams<{ code: string; title?: string; recap?: string; dest?: string }>();

  const pulseAnim = useRef(new Animated.Value(0.6)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }).start();
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 0.6, duration: 900, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  const { data: tour, isError } = useGetTourByCode(
    code ?? "",
    {
      query: {
        queryKey: getGetTourByCodeQueryKey(code ?? ""),
        enabled: !!code,
        retry: 1,
      },
    }
  );

  useEffect(() => {
    if (tour) {
      setReceivedTour(tour);
      if (dest === "invitation") {
        router.replace("/(tabs)/receive/invitation");
      } else {
        router.replace({
          pathname: "/(tabs)/receive/navigate",
          params: recap === "true" ? { openRecap: "true" } : {},
        });
      }
    }
  }, [tour]);

  const pt = Platform.OS === "web" ? 60 : insets.top + 20;
  const pb = Platform.OS === "web" ? 40 : insets.bottom + 24;

  if (isError) {
    return (
      <View style={[styles.container, { paddingTop: pt, paddingBottom: pb }]}>
        <LinearGradient colors={["rgba(10,2,5,0.97)", "#1C0A10"]} style={StyleSheet.absoluteFill} />
        <View style={styles.content}>
          <View style={styles.iconRing}>
            <Feather name="alert-circle" size={34} color={CORAL} />
          </View>
          <Text style={styles.errorTitle}>Could not load memory</Text>
          <Text style={styles.errorBody}>
            This journey couldn't be reached right now. Check your connection and try again.
          </Text>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => router.back()}
            activeOpacity={0.85}
          >
            <Text style={styles.backBtnText}>Go back</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: pt, paddingBottom: pb }]}>
      <LinearGradient
        colors={["rgba(10,2,5,0.97)", "#1C0A10", "rgba(30,8,16,0.98)"]}
        style={StyleSheet.absoluteFill}
      />

      <Animated.View style={[styles.content, { opacity: fadeAnim }]}>
        {/* Pulsing icon */}
        <Animated.View style={[styles.iconRing, { opacity: pulseAnim }]}>
          <Feather name="map-pin" size={34} color={CORAL} />
        </Animated.View>

        <Text style={styles.eyebrow}>REVISITING MEMORY</Text>
        {title ? (
          <Text style={styles.tourTitle} numberOfLines={3}>{title}</Text>
        ) : null}
        <Text style={styles.loadingLabel}>Opening your journey…</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0A0205",
  },
  content: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 36,
    gap: 14,
  },
  iconRing: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "rgba(232,72,85,0.14)",
    borderWidth: 1,
    borderColor: "rgba(232,72,85,0.35)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  eyebrow: {
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.45)",
    letterSpacing: 2.8,
  },
  tourTitle: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    color: "#fff",
    textAlign: "center",
    letterSpacing: -0.2,
    lineHeight: 30,
  },
  loadingLabel: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.45)",
    letterSpacing: 0.2,
    marginTop: 4,
  },
  errorTitle: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
    color: "#fff",
    textAlign: "center",
    marginTop: 8,
  },
  errorBody: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.55)",
    textAlign: "center",
    lineHeight: 21,
  },
  backBtn: {
    marginTop: 16,
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
  },
  backBtnText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.8)",
  },
});
