import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import React from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  useGetTour,
  useIncrementTourEdit,
  getGetTourQueryKey,
} from "@workspace/api-client-react";

import { SoundtrackSelector } from "@/components/SoundtrackSelector";

export default function SoundtrackScreen() {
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

  const { data: tour, isLoading } = useGetTour(id, {
    query: { queryKey: getGetTourQueryKey(id), enabled: !!id },
  });

  const incrementEdit = useIncrementTourEdit();

  const isEditLocked = !!(
    tour?.isLocked ||
    (tour?.isPublished &&
      ((tour?.editCount ?? 0) >= (tour?.isPublished ? 1 : 999)))
  );

  const paddingBottom = Platform.OS === "web" ? 34 : insets.bottom + 16;

  function handlePreview() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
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

  return (
    <View style={styles.container}>
      {/* Atmospheric background glows */}
      <View style={styles.glowTop} pointerEvents="none" />
      <View style={styles.glowBottom} pointerEvents="none" />

      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.back()}
          activeOpacity={0.8}
        >
          <Feather name="arrow-left" size={17} color="rgba(255,255,255,0.65)" />
        </TouchableOpacity>
        <Text style={styles.headerStep}>Set the mood</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 120 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Cinematic eyebrow */}
        <View style={styles.eyebrow}>
          <View style={styles.eyebrowLine} />
          <Text style={styles.eyebrowText}>ATMOSPHERE</Text>
        </View>

        {/* Title */}
        <Text style={styles.title}>Shape the{"\n"}Atmosphere</Text>

        {/* Subtitle */}
        <Text style={styles.subtitle}>
          Give this journey a pulse.{"\n"}Choose the sound this memory breathes in.
        </Text>

        {/* Divider */}
        <View style={styles.divider} />

        {/* Soundtrack selector */}
        {isLoading ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator color="#E84855" />
            <Text style={styles.loadingText}>Loading…</Text>
          </View>
        ) : tour ? (
          <SoundtrackSelector
            tourId={id}
            soundtrackUrl={tour.soundtrackUrl}
            soundtrackStartMs={tour.soundtrackStartMs}
            soundtrackEndMs={tour.soundtrackEndMs}
            isDisabled={isEditMode && isEditLocked}
          />
        ) : null}

        {/* Skip hint */}
        <TouchableOpacity
          style={styles.skipRow}
          onPress={handlePreview}
          activeOpacity={0.65}
        >
          <Text style={styles.skipText}>
            No soundtrack — take me to the preview
          </Text>
          <Feather name="arrow-right" size={13} color="rgba(255,255,255,0.25)" />
        </TouchableOpacity>
      </ScrollView>

      {/* CTA */}
      <View style={[styles.footer, { paddingBottom }]}>
        <TouchableOpacity
          style={styles.previewBtn}
          onPress={handlePreview}
          disabled={incrementEdit.isPending}
          activeOpacity={0.88}
        >
          {incrementEdit.isPending ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Text style={styles.previewBtnText}>
                {isEditMode && tour?.isPublished
                  ? "Preview to Re-approve"
                  : "Preview the Journey"}
              </Text>
              <Feather name="play" size={16} color="#fff" />
            </>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0205" },

  glowTop: {
    position: "absolute",
    top: -60,
    alignSelf: "center",
    width: 280,
    height: 220,
    borderRadius: 140,
    backgroundColor: "rgba(232,72,85,0.1)",
    transform: [{ scaleX: 1.5 }],
  },
  glowBottom: {
    position: "absolute",
    bottom: 100,
    right: -60,
    width: 200,
    height: 160,
    borderRadius: 100,
    backgroundColor: "rgba(255,159,28,0.06)",
    transform: [{ scaleX: 1.3 }],
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: "rgba(255,255,255,0.07)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerStep: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.3)",
    letterSpacing: 0.3,
  },

  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 24, paddingTop: 12 },

  eyebrow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 20,
  },
  eyebrowLine: {
    width: 20,
    height: 1.5,
    backgroundColor: "rgba(232,72,85,0.5)",
    borderRadius: 1,
  },
  eyebrowText: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(232,72,85,0.7)",
    letterSpacing: 2,
  },

  title: {
    fontSize: 42,
    fontFamily: "Caveat_600SemiBold",
    color: "rgba(255,255,255,0.93)",
    lineHeight: 50,
    letterSpacing: -0.5,
    marginBottom: 14,
  },

  subtitle: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.4)",
    lineHeight: 24,
    marginBottom: 32,
  },

  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(255,255,255,0.08)",
    marginBottom: 28,
  },

  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 20,
  },
  loadingText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.4)",
  },

  skipRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    justifyContent: "center",
    marginTop: 24,
    paddingVertical: 10,
  },
  skipText: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.25)",
  },

  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: "rgba(10,2,5,0.96)",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.08)",
  },
  previewBtn: {
    backgroundColor: "#E84855",
    borderRadius: 16,
    paddingVertical: 17,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    shadowColor: "#E84855",
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  previewBtnText: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
    letterSpacing: -0.2,
  },
});
