import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCreateTour } from "@workspace/api-client-react";

import { useColors } from "@/hooks/useColors";

export default function CreateTourScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState("");
  const [creatorName, setCreatorName] = useState("");
  const createTour = useCreateTour();

  const paddingBottom = Platform.OS === "web" ? 34 : insets.bottom + 24;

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
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingBottom }]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.hero}>
        <View style={[styles.heroIcon, { backgroundColor: "#FFF0EE" }]}>
          <Feather name="map-pin" size={32} color={colors.primary} />
        </View>
        <Text style={[styles.heroTitle, { color: colors.foreground }]}>
          Name your adventure
        </Text>
        <Text style={[styles.heroSub, { color: colors.mutedForeground }]}>
          Give your tour a title and let them know who it's from
        </Text>
      </View>

      <View style={styles.form}>
        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.mutedForeground }]}>
            Tour Title
          </Text>
          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                color: colors.foreground,
              },
            ]}
            placeholder="e.g. Our Anniversary Walk"
            placeholderTextColor={colors.mutedForeground}
            value={title}
            onChangeText={setTitle}
            returnKeyType="next"
            maxLength={60}
          />
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.mutedForeground }]}>
            Your Name
          </Text>
          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                color: colors.foreground,
              },
            ]}
            placeholder="e.g. Emma"
            placeholderTextColor={colors.mutedForeground}
            value={creatorName}
            onChangeText={setCreatorName}
            returnKeyType="done"
            onSubmitEditing={handleCreate}
            maxLength={40}
          />
        </View>
      </View>

      <TouchableOpacity
        style={[
          styles.button,
          {
            backgroundColor: isReady ? colors.primary : colors.muted,
            shadowColor: colors.primary,
          },
        ]}
        onPress={handleCreate}
        disabled={!isReady || createTour.isPending}
        activeOpacity={0.85}
      >
        {createTour.isPending ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <>
            <Text style={[styles.buttonText, { color: isReady ? "#fff" : colors.mutedForeground }]}>
              Continue
            </Text>
            <Feather name="arrow-right" size={20} color={isReady ? "#fff" : colors.mutedForeground} />
          </>
        )}
      </TouchableOpacity>

      {createTour.isError && (
        <Text style={[styles.error, { color: colors.destructive }]}>
          Something went wrong. Please try again.
        </Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 24, gap: 32 },
  hero: { alignItems: "center", gap: 10, paddingTop: 16 },
  heroIcon: {
    width: 72,
    height: 72,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  heroTitle: { fontSize: 22, fontFamily: "Inter_700Bold", textAlign: "center" },
  heroSub: { fontSize: 14, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 20 },
  form: { gap: 20 },
  field: { gap: 8 },
  label: { fontSize: 13, fontFamily: "Inter_500Medium", textTransform: "uppercase", letterSpacing: 0.5 },
  input: {
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    fontFamily: "Inter_400Regular",
  },
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    paddingVertical: 16,
    gap: 8,
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  buttonText: { fontSize: 17, fontFamily: "Inter_600SemiBold" },
  error: { fontSize: 14, fontFamily: "Inter_400Regular", textAlign: "center" },
});
