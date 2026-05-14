import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useGetTourByCode, getGetTourByCodeQueryKey } from "@workspace/api-client-react";
import type { Tour } from "@workspace/api-client-react";

import { useColors } from "@/hooks/useColors";
import { useTour } from "@/context/TourContext";

export default function ReceiveScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { setReceivedTour } = useTour();
  const [code, setCode] = useState("");
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);
  const inputRef = useRef<TextInput>(null);

  const paddingTop = Platform.OS === "web" ? 67 : insets.top + 20;
  const paddingBottom = Platform.OS === "web" ? 34 : insets.bottom + 24;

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
    router.push("/(tabs)/receive/navigate");
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop, paddingBottom }]}>
      <View style={styles.hero}>
        <View style={[styles.giftIcon, { backgroundColor: "#FFF8EC" }]}>
          <Feather name="gift" size={36} color={colors.accent} />
        </View>
        <Text style={[styles.title, { color: colors.foreground }]}>You got a tour!</Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          Enter the code someone shared with you to begin your adventure
        </Text>
      </View>

      <View style={styles.inputSection}>
        <TextInput
          ref={inputRef}
          style={[
            styles.codeInput,
            {
              backgroundColor: colors.card,
              borderColor: submittedCode && isError ? colors.destructive : colors.border,
              color: colors.primary,
            },
          ]}
          placeholder="ABCD12"
          placeholderTextColor={colors.mutedForeground}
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
          autoFocus
        />

        <TouchableOpacity
          style={[
            styles.searchButton,
            { backgroundColor: code.trim().length >= 4 ? colors.primary : colors.muted },
          ]}
          onPress={handleSubmit}
          disabled={code.trim().length < 4 || isLoading}
          activeOpacity={0.85}
        >
          {isLoading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Text
                style={[
                  styles.searchText,
                  { color: code.trim().length >= 4 ? "#fff" : colors.mutedForeground },
                ]}
              >
                Find Tour
              </Text>
              <Feather
                name="search"
                size={18}
                color={code.trim().length >= 4 ? "#fff" : colors.mutedForeground}
              />
            </>
          )}
        </TouchableOpacity>

        {submittedCode && isError && (
          <View style={styles.errorRow}>
            <Feather name="alert-circle" size={16} color={colors.destructive} />
            <Text style={[styles.errorText, { color: colors.destructive }]}>
              No tour found with that code. Double-check and try again.
            </Text>
          </View>
        )}
      </View>

      {tour && (
        <View style={[styles.tourCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <LinearGradient
            colors={["#FFE0E4", "#FFF9F8"]}
            style={styles.tourCardGradient}
          >
            <View style={styles.tourCardHeader}>
              <Feather name="map-pin" size={20} color={colors.primary} />
              <Text style={[styles.tourCardFrom, { color: colors.mutedForeground }]}>
                From {tour.creatorName}
              </Text>
            </View>
            <Text style={[styles.tourCardTitle, { color: colors.foreground }]}>
              {tour.title}
            </Text>
            <Text style={[styles.tourCardStops, { color: colors.mutedForeground }]}>
              {tour.waypoints.length} stop{tour.waypoints.length !== 1 ? "s" : ""} along the way
            </Text>

            <TouchableOpacity
              style={[styles.startButton, { backgroundColor: colors.primary }]}
              onPress={() => handleStart(tour)}
              activeOpacity={0.85}
            >
              <Text style={styles.startText}>Begin the Journey</Text>
              <Feather name="compass" size={20} color="#fff" />
            </TouchableOpacity>
          </LinearGradient>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 24, gap: 32 },
  hero: { alignItems: "center", gap: 10, paddingTop: 8 },
  giftIcon: {
    width: 80,
    height: 80,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  title: { fontSize: 26, fontFamily: "Inter_700Bold", textAlign: "center" },
  subtitle: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 22,
    maxWidth: 280,
  },
  inputSection: { gap: 12 },
  codeInput: {
    borderWidth: 2,
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingVertical: 18,
    fontSize: 28,
    fontFamily: "Inter_700Bold",
    textAlign: "center",
    letterSpacing: 6,
  },
  searchButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    paddingVertical: 15,
    gap: 8,
  },
  searchText: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  errorRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  errorText: { fontSize: 14, fontFamily: "Inter_400Regular", flex: 1 },
  tourCard: {
    borderRadius: 20,
    borderWidth: 1.5,
    overflow: "hidden",
  },
  tourCardGradient: { padding: 20, gap: 8 },
  tourCardHeader: { flexDirection: "row", alignItems: "center", gap: 6 },
  tourCardFrom: { fontSize: 14, fontFamily: "Inter_500Medium" },
  tourCardTitle: { fontSize: 22, fontFamily: "Inter_700Bold" },
  tourCardStops: { fontSize: 14, fontFamily: "Inter_400Regular" },
  startButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    paddingVertical: 14,
    gap: 8,
    marginTop: 8,
  },
  startText: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#fff" },
});
