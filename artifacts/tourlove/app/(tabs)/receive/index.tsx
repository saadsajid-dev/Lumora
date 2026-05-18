/**
 * Receive screen — entering a share code to discover a memory.
 * Emotional tone: discovery, anticipation, a gift from someone.
 */
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  useGetTourByCode,
  useGetLibraryReceived,
  getGetTourByCodeQueryKey,
} from "@workspace/api-client-react";
import type { Tour } from "@workspace/api-client-react";

import { useTour } from "@/context/TourContext";

const CORAL = "#E84855";

export default function ReceiveScreen() {
  const insets = useSafeAreaInsets();
  const { setReceivedTour } = useTour();
  const [code, setCode] = useState("");
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);
  const [recognitionInfo, setRecognitionInfo] = useState<{ message: string } | null>(null);
  const inputRef = useRef<TextInput>(null);
  const screenOpacity = useRef(new Animated.Value(1)).current;
  const recognitionAnim = useRef(new Animated.Value(0)).current;
  const hasHandledRef = useRef(false);

  const { data: received } = useGetLibraryReceived();

  const { data: tour, isLoading, isError } = useGetTourByCode(
    submittedCode ?? "",
    {
      query: {
        queryKey: getGetTourByCodeQueryKey(submittedCode ?? ""),
        enabled: !!submittedCode,
        retry: false,
      },
    }
  );

  function handleSubmit() {
    const clean = code.trim().toUpperCase();
    if (clean.length < 4) return;
    setSubmittedCode(clean);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }

  function handleStart(t: Tour) {
    setReceivedTour(t);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Animated.timing(screenOpacity, { toValue: 0, duration: 300, useNativeDriver: true }).start(() => {
      router.push("/(tabs)/receive/invitation");
    });
  }

  // Reset handling guard whenever the user submits a new code
  useEffect(() => {
    hasHandledRef.current = false;
    setRecognitionInfo(null);
    recognitionAnim.setValue(0);
  }, [submittedCode]); // eslint-disable-line react-hooks/exhaustive-deps

  // When both the tour and library data are ready, decide which path to take:
  // — tour already in library → cinematic recognition overlay → navigate to library
  // — new discovery → fade to invitation (the sealed reveal moment)
  useEffect(() => {
    if (!tour || !submittedCode) return;
    if (received === undefined) return; // wait for library data
    if (hasHandledRef.current) return;
    hasHandledRef.current = true;

    const existing = received.find((r) => r.tourId === tour.id);
    if (existing) {
      // Memory is already known — guide gently back to the library
      const state: "unopened" | "in_progress" | "completed" = existing.isCompleted
        ? "completed"
        : existing.startedAt
        ? "in_progress"
        : "unopened";
      const messages: Record<typeof state, string> = {
        unopened: "Already waiting for you.",
        in_progress: "This journey is already unfolding.",
        completed: "You've walked this path before.",
      };
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setRecognitionInfo({ message: messages[state] });
      Animated.timing(recognitionAnim, { toValue: 1, duration: 420, useNativeDriver: true }).start(() => {
        setTimeout(() => {
          Animated.timing(screenOpacity, { toValue: 0, duration: 300, useNativeDriver: true }).start(() => {
            router.replace({
              pathname: "/(tabs)",
              params: { spotlight: String(existing.id) },
            } as never);
          });
        }, 1600);
      });
    } else {
      // New discovery — invitation is the reveal moment
      handleStart(tour);
    }
  }, [tour, received]); // eslint-disable-line react-hooks/exhaustive-deps

  const isReady = code.trim().length >= 4;

  return (
    <Animated.View style={[styles.root, { opacity: screenOpacity }]}>
      <LinearGradient
        colors={["#100A14", "#0A0710", "#070508"]}
        locations={[0, 0.5, 1]}
        style={StyleSheet.absoluteFill}
      />

      {/* Ambient glow */}
      <View style={styles.ambientGlow} pointerEvents="none" />

      {/* Top bar */}
      <View style={[styles.topBar, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.back()}
          activeOpacity={0.7}
        >
          <Feather name="arrow-left" size={18} color="rgba(255,255,255,0.5)" />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        style={styles.body}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={0}
      >
        {/* Hero */}
        <View style={styles.hero}>
          <View style={styles.eyebrow}>
            <View style={styles.eyebrowLine} />
            <Text style={styles.eyebrowText}>someone made this for you</Text>
          </View>
          <Text style={styles.headline}>A memory{"\n"}awaits you.</Text>
          <Text style={styles.subline}>
            Enter the code someone shared with you{"\n"}to step into their journey.
          </Text>
        </View>

        {/* Code input */}
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Share code</Text>
          <TextInput
            ref={inputRef}
            style={[
              styles.codeInput,
              isReady && styles.codeInputReady,
              submittedCode && isError && styles.codeInputError,
            ]}
            placeholder="ABCD12"
            placeholderTextColor="rgba(255,255,255,0.15)"
            value={code}
            onChangeText={(t) => {
              setCode(t.toUpperCase());
              setSubmittedCode(null);
            }}
            autoCapitalize="characters"
            maxLength={8}
            returnKeyType="go"
            onSubmitEditing={handleSubmit}
            autoCorrect={false}
            selectionColor={CORAL}
          />
          {submittedCode && isError && (
            <View style={styles.errorRow}>
              <Feather name="alert-circle" size={14} color="rgba(232,72,85,0.7)" />
              <Text style={styles.errorText}>
                No memory found with that code. Try again.
              </Text>
            </View>
          )}
        </View>

        {/* Reveal CTA */}
        <TouchableOpacity
          style={[styles.cta, !isReady && styles.ctaDimmed]}
          onPress={handleSubmit}
          disabled={!isReady || isLoading}
          activeOpacity={0.85}
        >
          {isLoading ? (
            <ActivityIndicator color={isReady ? "#fff" : "rgba(255,255,255,0.3)"} />
          ) : (
            <>
              <Text style={[styles.ctaText, !isReady && styles.ctaTextDimmed]}>
                Reveal the journey
              </Text>
              <Feather
                name="compass"
                size={18}
                color={isReady ? "#fff" : "rgba(255,255,255,0.22)"}
              />
            </>
          )}
        </TouchableOpacity>

      </KeyboardAvoidingView>

      {/* Home indicator */}
      <View
        style={[styles.homeIndicator, { marginBottom: insets.bottom > 0 ? insets.bottom - 4 : 10 }]}
      />

      {/* Recognition overlay — shown when the tour is already in the library */}
      {recognitionInfo && (
        <Animated.View
          style={[styles.recognitionOverlay, { opacity: recognitionAnim }]}
          pointerEvents="none"
        >
          <LinearGradient
            colors={["#100A14", "#0A0710", "#070508"]}
            locations={[0, 0.5, 1]}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.recognitionGlow} pointerEvents="none" />
          <View style={styles.recognitionContent}>
            <Text style={styles.recognitionGlyph}>✦</Text>
            <Text style={styles.recognitionMessage}>{recognitionInfo.message}</Text>
            <Text style={styles.recognitionSub}>Opening your library…</Text>
          </View>
        </Animated.View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },

  ambientGlow: {
    position: "absolute",
    alignSelf: "center",
    top: -60,
    width: 300,
    height: 220,
    borderRadius: 150,
    backgroundColor: "rgba(232,72,85,0.1)",
    transform: [{ scaleY: 0.6 }],
  },

  topBar: { paddingHorizontal: 20 },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: "rgba(255,255,255,0.07)",
    alignItems: "center",
    justifyContent: "center",
  },

  body: {
    flex: 1,
    paddingHorizontal: 28,
    justifyContent: "center",
    paddingBottom: 24,
    gap: 24,
  },

  // Hero
  hero: { gap: 10 },
  eyebrow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
  eyebrowLine: { width: 18, height: 1, backgroundColor: "rgba(232,72,85,0.45)" },
  eyebrowText: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    color: "rgba(232,72,85,0.65)",
    letterSpacing: 1.8,
    textTransform: "uppercase",
  },
  headline: {
    fontFamily: "Caveat_600SemiBold",
    fontSize: 44,
    color: "rgba(255,255,255,0.92)",
    lineHeight: 52,
    letterSpacing: -0.5,
  },
  subline: {
    fontSize: 13.5,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.3)",
    lineHeight: 21,
  },

  // Input
  inputGroup: { gap: 10 },
  inputLabel: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.3)",
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  codeInput: {
    backgroundColor: "rgba(255,255,255,0.05)",
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.08)",
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingVertical: 18,
    fontSize: 32,
    fontFamily: "Inter_700Bold",
    textAlign: "center",
    letterSpacing: 8,
    color: "rgba(255,255,255,0.85)",
  },
  codeInputReady: {
    borderColor: "rgba(232,72,85,0.35)",
    backgroundColor: "rgba(232,72,85,0.05)",
    color: "#E84855",
  },
  codeInputError: {
    borderColor: "rgba(232,72,85,0.5)",
  },
  errorRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  errorText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: "rgba(232,72,85,0.65)",
    flex: 1,
  },

  // CTA
  cta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: CORAL,
    borderRadius: 16,
    paddingVertical: 17,
    shadowColor: CORAL,
    shadowOpacity: 0.32,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 7 },
    elevation: 7,
  },
  ctaDimmed: {
    backgroundColor: "rgba(255,255,255,0.07)",
    shadowOpacity: 0,
    elevation: 0,
  },
  ctaText: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#fff" },
  ctaTextDimmed: { color: "rgba(255,255,255,0.25)" },

  // Recognition overlay — cinematic "already known" state
  recognitionOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  recognitionGlow: {
    position: "absolute",
    alignSelf: "center",
    top: "38%",
    width: 300,
    height: 220,
    borderRadius: 150,
    backgroundColor: "rgba(232,72,85,0.12)",
    transform: [{ scaleY: 0.55 }],
  },
  recognitionContent: {
    alignItems: "center",
    gap: 14,
  },
  recognitionGlyph: {
    fontSize: 26,
    color: "rgba(232,72,85,0.65)",
    marginBottom: 4,
  },
  recognitionMessage: {
    fontFamily: "Caveat_600SemiBold",
    fontSize: 34,
    color: "rgba(255,255,255,0.9)",
    textAlign: "center",
    letterSpacing: -0.3,
  },
  recognitionSub: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.22)",
    letterSpacing: 0.5,
  },

  homeIndicator: {
    alignSelf: "center",
    width: 120,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.15)",
  },
});
