import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCreateTour } from "@workspace/api-client-react";

const CORAL = "#E84855";

export default function CreateTourScreen() {
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState("");
  const [creatorName, setCreatorName] = useState("");
  const createTour = useCreateTour();
  const creatorRef = useRef<TextInput>(null);

  async function handleCreate() {
    if (!title.trim() || !creatorName.trim()) return;
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    createTour.mutate(
      { data: { title: title.trim(), creatorName: creatorName.trim() } },
      {
        onSuccess: (tour) => {
          router.push({
            pathname: "/(tabs)/create/waypoints",
            params: { tourId: String(tour.id), tourCode: tour.code },
          });
        },
      }
    );
  }

  const isReady = title.trim().length > 0 && creatorName.trim().length > 0;

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={["#160A0E", "#0D0508", "#080308"]}
        locations={[0, 0.45, 1]}
        style={StyleSheet.absoluteFill}
      />

      {/* Ambient coral glow */}
      <View
        style={[styles.ambientGlow, { top: insets.top - 80 }]}
        pointerEvents="none"
      />

      {/* Top bar — back button */}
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
        {/* Eyebrow */}
        <View style={styles.eyebrow}>
          <View style={styles.eyebrowLine} />
          <Text style={styles.eyebrowText}>craft a memory</Text>
        </View>

        {/* Cinematic headline */}
        <Text style={styles.headline}>
          What will they{"\n"}remember this as?
        </Text>
        <Text style={styles.subline}>
          Give this journey a name that will live{"\n"}with them long after the
          last stop.
        </Text>

        {/* Memory name field */}
        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Memory name</Text>
          <TextInput
            style={[styles.titleInput, title.length > 0 && styles.titleInputActive]}
            placeholder="e.g. Our last summer together"
            placeholderTextColor="rgba(255,255,255,0.2)"
            value={title}
            onChangeText={setTitle}
            returnKeyType="next"
            onSubmitEditing={() => creatorRef.current?.focus()}
            maxLength={60}
            selectionColor={CORAL}
          />
        </View>

        {/* Creator name — subtle secondary */}
        <View style={[styles.fieldGroup, { marginBottom: 40 }]}>
          <Text style={styles.fieldLabel}>From</Text>
          <TextInput
            ref={creatorRef}
            style={[styles.creatorInput, creatorName.length > 0 && styles.creatorInputActive]}
            placeholder="Your name"
            placeholderTextColor="rgba(255,255,255,0.2)"
            value={creatorName}
            onChangeText={setCreatorName}
            returnKeyType="done"
            onSubmitEditing={handleCreate}
            maxLength={40}
            selectionColor={CORAL}
          />
        </View>

        {/* CTA */}
        <TouchableOpacity
          style={[styles.cta, !isReady && styles.ctaDimmed]}
          onPress={handleCreate}
          disabled={!isReady || createTour.isPending}
          activeOpacity={0.85}
        >
          {createTour.isPending ? (
            <ActivityIndicator color={isReady ? "#fff" : "rgba(255,255,255,0.35)"} />
          ) : (
            <>
              <Text style={[styles.ctaText, !isReady && styles.ctaTextDimmed]}>
                Begin placing moments
              </Text>
              <Feather
                name="arrow-right"
                size={18}
                color={isReady ? "#fff" : "rgba(255,255,255,0.22)"}
              />
            </>
          )}
        </TouchableOpacity>

        {createTour.isError && (
          <Text style={styles.errorText}>
            Something went wrong. Please try again.
          </Text>
        )}
      </KeyboardAvoidingView>

      {/* Home indicator */}
      <View
        style={[styles.homeIndicator, { marginBottom: insets.bottom > 0 ? insets.bottom - 4 : 10 }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },

  ambientGlow: {
    position: "absolute",
    alignSelf: "center",
    width: 340,
    height: 260,
    borderRadius: 170,
    backgroundColor: "rgba(232,72,85,0.13)",
    transform: [{ scaleY: 0.6 }],
  },

  topBar: {
    paddingHorizontal: 20,
  },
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
    paddingBottom: 32,
  },

  eyebrow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 18,
  },
  eyebrowLine: {
    width: 18,
    height: 1,
    backgroundColor: "rgba(232,72,85,0.5)",
  },
  eyebrowText: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    color: "rgba(232,72,85,0.7)",
    letterSpacing: 2,
    textTransform: "uppercase",
  },

  headline: {
    fontFamily: "Caveat_600SemiBold",
    fontSize: 44,
    color: "rgba(255,255,255,0.92)",
    lineHeight: 52,
    marginBottom: 10,
    letterSpacing: -0.5,
  },
  subline: {
    fontSize: 13.5,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.32)",
    lineHeight: 21,
    marginBottom: 40,
  },

  fieldGroup: { marginBottom: 16 },
  fieldLabel: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.3)",
    letterSpacing: 1.2,
    textTransform: "uppercase",
    marginBottom: 10,
  },

  titleInput: {
    backgroundColor: "rgba(255,255,255,0.05)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 16,
    fontFamily: "Caveat_400Regular",
    fontSize: 26,
    color: "rgba(255,255,255,0.88)",
  },
  titleInputActive: {
    borderColor: "rgba(232,72,85,0.35)",
    backgroundColor: "rgba(232,72,85,0.04)",
  },

  creatorInput: {
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.07)",
    borderRadius: 13,
    paddingHorizontal: 16,
    paddingVertical: 13,
    fontFamily: "Inter_400Regular",
    fontSize: 16,
    color: "rgba(255,255,255,0.72)",
  },
  creatorInputActive: {
    borderColor: "rgba(255,255,255,0.13)",
    backgroundColor: "rgba(255,255,255,0.04)",
  },

  cta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: CORAL,
    borderRadius: 16,
    paddingVertical: 17,
    shadowColor: CORAL,
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  ctaDimmed: {
    backgroundColor: "rgba(255,255,255,0.07)",
    shadowOpacity: 0,
    elevation: 0,
  },
  ctaText: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },
  ctaTextDimmed: {
    color: "rgba(255,255,255,0.25)",
  },
  errorText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: CORAL,
    textAlign: "center",
    marginTop: 16,
  },

  homeIndicator: {
    alignSelf: "center",
    width: 120,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.18)",
  },
});
