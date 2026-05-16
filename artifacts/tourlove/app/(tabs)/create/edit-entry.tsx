import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import React, { useRef, useState } from "react";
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
import {
  useGetTourByCode,
  getGetTourByCodeQueryKey,
} from "@workspace/api-client-react";

import { useColors } from "@/hooks/useColors";

const EDIT_LIMIT = 3;

export default function EditEntryScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [code, setCode] = useState("");
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);
  const inputRef = useRef<TextInput>(null);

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

  function handleFind() {
    const clean = code.trim().toUpperCase();
    if (clean.length < 4) return;
    setSubmittedCode(clean);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }

  function handleBeginEditing() {
    if (!tour) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push({
      pathname: "/(tabs)/create/waypoints",
      params: {
        tourId: String(tour.id),
        tourCode: tour.code,
        isEditMode: "true",
      },
    });
  }

  const editsUsed = tour?.editCount ?? 0;
  const editsRemaining = EDIT_LIMIT - editsUsed;
  const isEditLocked = !!(tour?.isLocked || editsRemaining <= 0);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingBottom }]}
      keyboardShouldPersistTaps="handled"
    >
      {/* ── Hero ── */}
      <View style={styles.hero}>
        <View style={[styles.heroIcon, { backgroundColor: "#FFF8EC" }]}>
          <Feather name="edit-2" size={32} color={colors.accent} />
        </View>
        <Text style={[styles.heroTitle, { color: colors.foreground }]}>
          Edit a Memory
        </Text>
        <Text style={[styles.heroSub, { color: colors.mutedForeground }]}>
          Enter the code from your memory to make changes.{"\n"}Each memory can be edited up to 3 times.
        </Text>
      </View>

      {/* ── Code input ── */}
      <View style={styles.inputSection}>
        <TextInput
          ref={inputRef}
          style={[
            styles.codeInput,
            {
              backgroundColor: colors.card,
              borderColor:
                submittedCode && isError ? colors.destructive : colors.border,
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
          onSubmitEditing={handleFind}
          autoCorrect={false}
        />

        <TouchableOpacity
          style={[
            styles.findButton,
            {
              backgroundColor:
                code.trim().length >= 4 ? colors.primary : colors.muted,
            },
          ]}
          onPress={handleFind}
          disabled={code.trim().length < 4 || isLoading}
          activeOpacity={0.85}
        >
          {isLoading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Text
                style={[
                  styles.findButtonText,
                  {
                    color:
                      code.trim().length >= 4
                        ? "#fff"
                        : colors.mutedForeground,
                  },
                ]}
              >
                Find Memory
              </Text>
              <Feather
                name="search"
                size={18}
                color={
                  code.trim().length >= 4 ? "#fff" : colors.mutedForeground
                }
              />
            </>
          )}
        </TouchableOpacity>

        {submittedCode && isError && (
          <View style={styles.errorRow}>
            <Feather name="alert-circle" size={16} color={colors.destructive} />
            <Text style={[styles.errorText, { color: colors.destructive }]}>
              No memory found with that code. Double-check and try again.
            </Text>
          </View>
        )}
      </View>

      {/* ── Memory card (once found) ── */}
      {tour && (
        <View
          style={[
            styles.memoryCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <LinearGradient
            colors={isEditLocked ? ["#F5F5F5", "#F0F0F0"] : ["#FFF0EE", "#FFF9F8"]}
            style={styles.cardGradient}
          >
            {/* Header */}
            <View style={styles.cardHeader}>
              <Feather
                name="map-pin"
                size={18}
                color={isEditLocked ? colors.mutedForeground : colors.primary}
              />
              <Text style={[styles.cardFrom, { color: colors.mutedForeground }]}>
                By {tour.creatorName}
              </Text>
            </View>

            <Text
              style={[
                styles.cardTitle,
                { color: isEditLocked ? colors.mutedForeground : colors.foreground },
              ]}
            >
              {tour.title}
            </Text>

            <Text style={[styles.cardStops, { color: colors.mutedForeground }]}>
              {tour.waypoints.length} stop{tour.waypoints.length !== 1 ? "s" : ""}
            </Text>

            {/* Edit status */}
            {!isEditLocked ? (
              <View
                style={[
                  styles.editStatusRow,
                  { backgroundColor: "rgba(232,72,85,0.08)", borderColor: "rgba(232,72,85,0.18)" },
                ]}
              >
                <Feather name="edit-2" size={13} color={colors.primary} />
                <Text style={[styles.editStatusText, { color: colors.primary }]}>
                  {editsRemaining === 1
                    ? "1 edit remaining"
                    : `${editsRemaining} edits remaining`}
                </Text>
              </View>
            ) : (
              <View
                style={[
                  styles.editStatusRow,
                  { backgroundColor: "rgba(0,0,0,0.05)", borderColor: "rgba(0,0,0,0.1)" },
                ]}
              >
                <Feather name="lock" size={13} color={colors.mutedForeground} />
                <Text style={[styles.editStatusText, { color: colors.mutedForeground }]}>
                  {tour.isLocked ? "Journey started" : "Edit limit reached"}
                </Text>
              </View>
            )}

            {/* Locked message */}
            {isEditLocked && (
              <Text style={[styles.lockedMessage, { color: colors.mutedForeground }]}>
                {tour.isLocked
                  ? "This memory has already been experienced and can no longer be changed."
                  : "This memory has reached its edit limit and can no longer be changed."}
              </Text>
            )}

            {/* CTA */}
            <TouchableOpacity
              style={[
                styles.editButton,
                {
                  backgroundColor: isEditLocked ? colors.muted : colors.primary,
                  shadowColor: colors.primary,
                },
              ]}
              onPress={handleBeginEditing}
              disabled={isEditLocked}
              activeOpacity={0.85}
            >
              <Feather
                name={isEditLocked ? "lock" : "edit-2"}
                size={18}
                color={isEditLocked ? colors.mutedForeground : "#fff"}
              />
              <Text
                style={[
                  styles.editButtonText,
                  { color: isEditLocked ? colors.mutedForeground : "#fff" },
                ]}
              >
                {isEditLocked
                  ? "Editing Unavailable"
                  : editsRemaining === 1
                  ? "Begin Editing · Last Edit"
                  : `Begin Editing · ${editsRemaining} Edits Left`}
              </Text>
            </TouchableOpacity>
          </LinearGradient>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 24, gap: 28 },

  hero: { alignItems: "center", gap: 10, paddingTop: 8 },
  heroIcon: {
    width: 72,
    height: 72,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  heroTitle: { fontSize: 22, fontFamily: "Inter_700Bold", textAlign: "center" },
  heroSub: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 20,
    maxWidth: 290,
  },

  inputSection: { gap: 12 },
  codeInput: {
    borderWidth: 2,
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingVertical: 16,
    fontSize: 26,
    fontFamily: "Inter_700Bold",
    textAlign: "center",
    letterSpacing: 6,
  },
  findButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    paddingVertical: 15,
    gap: 8,
  },
  findButtonText: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  errorRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  errorText: { fontSize: 14, fontFamily: "Inter_400Regular", flex: 1 },

  memoryCard: {
    borderRadius: 20,
    borderWidth: 1.5,
    overflow: "hidden",
  },
  cardGradient: { padding: 20, gap: 8 },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 6 },
  cardFrom: { fontSize: 13, fontFamily: "Inter_500Medium" },
  cardTitle: { fontSize: 20, fontFamily: "Inter_700Bold" },
  cardStops: { fontSize: 13, fontFamily: "Inter_400Regular" },

  editStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 8,
    borderWidth: 1,
    paddingVertical: 7,
    paddingHorizontal: 10,
    marginTop: 4,
    alignSelf: "flex-start",
  },
  editStatusText: { fontSize: 13, fontFamily: "Inter_500Medium" },
  lockedMessage: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    lineHeight: 19,
    fontStyle: "italic",
    marginTop: 4,
  },

  editButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    paddingVertical: 14,
    gap: 8,
    marginTop: 10,
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 4,
  },
  editButtonText: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
});
