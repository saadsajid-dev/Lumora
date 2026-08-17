import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import DateTimePicker from "@react-native-community/datetimepicker";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { NestableScrollContainer } from "react-native-draggable-flatlist";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  useGetTour,
  useAddWaypoint,
  useUpdateWaypoint,
  getGetTourQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

import StoryBlockEditor, {
  type StoryBlockInput,
  type StoryBlockType,
} from "@/components/StoryBlockEditor";

export default function MomentComposerScreen() {
  const insets = useSafeAreaInsets();
  const {
    tourId,
    tourCode,
    waypointId,
    pendingLat,
    pendingLng,
    pendingTitle: pendingTitleParam,
    pendingLocationRef: pendingLocRefParam,
    isEditMode: isEditModeParam,
    returnToWaiting,
  } = useLocalSearchParams<{
    tourId: string;
    tourCode: string;
    waypointId?: string;
    pendingLat?: string;
    pendingLng?: string;
    pendingTitle?: string;
    pendingLocationRef?: string;
    isEditMode?: string;
    returnToWaiting?: string;
  }>();

  const id = parseInt(tourId ?? "0", 10);
  const wpId = waypointId ? parseInt(waypointId, 10) : null;
  const isEditing = wpId !== null;

  const queryClient = useQueryClient();
  const { data: tour } = useGetTour(id, {
    query: { queryKey: getGetTourQueryKey(id), enabled: !!id },
  });

  const addWaypoint = useAddWaypoint();
  const updateWaypoint = useUpdateWaypoint();

  const [title, setTitle] = useState("");
  const [locationRef, setLocationRef] = useState("");
  const [memoryDate, setMemoryDate] = useState("");
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [blocks, setBlocks] = useState<StoryBlockInput[]>([]);
  const [initialized, setInitialized] = useState(false);
  const titleInputRef = useRef<TextInput>(null);

  function handlePickDate(_event: unknown, selected?: Date) {
    setShowDatePicker(Platform.OS === "ios");
    if (selected) {
      const formatted = selected.toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      });
      setMemoryDate(formatted);
    }
  }

  const waypoints = tour?.waypoints ?? [];
  const editingWaypoint = wpId ? waypoints.find((w) => w.id === wpId) ?? null : null;

  useEffect(() => {
    if (initialized) return;
    if (isEditing && editingWaypoint) {
      setTitle(editingWaypoint.title);
      setLocationRef(editingWaypoint.locationRef ?? "");
      setMemoryDate(editingWaypoint.memoryDate ?? "");
      const existing =
        (editingWaypoint.storyBlocks as StoryBlockInput[] | null | undefined) ?? [];
      setBlocks(
        existing.map((b) => ({
          id: b.id,
          type: b.type as StoryBlockType,
          text: b.text,
          url: b.url,
        }))
      );
      setInitialized(true);
    } else if (!isEditing) {
      setTitle(pendingTitleParam ?? "");
      setLocationRef(pendingLocRefParam ?? "");
      setBlocks([]);
      setInitialized(true);
      const t = setTimeout(() => titleInputRef.current?.focus(), 200);
      return () => clearTimeout(t);
    }
  }, [editingWaypoint, isEditing, initialized]);

  function handleSave() {
    if (!title.trim()) return;
    const blockPayload = blocks.map((b) => ({
      id: b.id,
      type: b.type,
      ...(b.text !== undefined ? { text: b.text } : {}),
      ...(b.url !== undefined ? { url: b.url } : {}),
    }));

    if (isEditing && editingWaypoint) {
      updateWaypoint.mutate(
        {
          id,
          waypointId: editingWaypoint.id,
          data: {
            title: title.trim(),
            locationRef: locationRef.trim() || undefined,
            memoryDate: memoryDate.trim() || undefined,
            storyBlocks: blockPayload,
          },
        },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: getGetTourQueryKey(id) });
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            router.back();
          },
          onError: () => {
            Alert.alert("Save failed", "Could not save changes. Please try again.");
          },
        }
      );
    } else {
      const orderIndex = waypoints.length + 1;
      addWaypoint.mutate(
        {
          id,
          data: {
            title: title.trim(),
            latitude: parseFloat(pendingLat ?? "0"),
            longitude: parseFloat(pendingLng ?? "0"),
            orderIndex,
            ...(locationRef.trim() ? { locationRef: locationRef.trim() } : {}),
            ...(memoryDate.trim() ? { memoryDate: memoryDate.trim() } : {}),
            ...(blockPayload.length > 0 ? { storyBlocks: blockPayload } : {}),
          },
        },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: getGetTourQueryKey(id) });
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            router.back();
          },
          onError: () => {
            Alert.alert("Save failed", "Could not add this stop. Please try again.");
          },
        }
      );
    }
  }

  const isSaving = addWaypoint.isPending || updateWaypoint.isPending;
  const stopIndex = isEditing ? waypoints.findIndex((w) => w.id === wpId) : waypoints.length;
  const paddingBottom = Platform.OS === "web" ? 34 : insets.bottom + 16;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      {/* Ambient coral glow */}
      <View style={styles.ambientGlow} pointerEvents="none" />

      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.back()}
          activeOpacity={0.75}
        >
          <Feather name="arrow-left" size={17} color="rgba(255,255,255,0.65)" />
        </TouchableOpacity>
        <Text style={styles.headerProgress}>
          {isEditing
            ? `Stop ${stopIndex + 1} of ${waypoints.length}`
            : "New moment"}
        </Text>
        <View style={{ width: 36 }} />
      </View>

      <NestableScrollContainer
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 140 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Eyebrow */}
        <View style={styles.eyebrow}>
          <View style={styles.eyebrowLine} />
          <Text style={styles.eyebrowText}>
            {isEditing ? "EDIT THIS STOP" : "COMPOSE THIS STOP"}
          </Text>
        </View>

        {/* Large Caveat title */}
        <TextInput
          ref={titleInputRef}
          style={styles.titleInput}
          placeholder="Name this place…"
          placeholderTextColor="rgba(255,255,255,0.16)"
          value={title}
          onChangeText={setTitle}
          maxLength={60}
          multiline={false}
          returnKeyType="next"
        />

        {/* Location ref */}
        <TextInput
          style={styles.locationInput}
          placeholder="Where is this? (optional)"
          placeholderTextColor="rgba(255,255,255,0.2)"
          value={locationRef}
          onChangeText={setLocationRef}
          maxLength={80}
          returnKeyType="done"
        />

        {/* Memory date - freeform text, or pick from calendar */}
        <View style={styles.dateRow}>
          <TextInput
            style={styles.dateInput}
            placeholder="When was this? (optional)"
            placeholderTextColor="rgba(255,255,255,0.2)"
            value={memoryDate}
            onChangeText={setMemoryDate}
            maxLength={60}
            returnKeyType="done"
          />
          <TouchableOpacity
            style={styles.dateIconBtn}
            onPress={() => setShowDatePicker(true)}
            activeOpacity={0.7}
            hitSlop={8}
          >
            <Feather name="calendar" size={16} color="rgba(255,255,255,0.4)" />
          </TouchableOpacity>
        </View>
        {showDatePicker && (
          <View style={styles.datePickerWrap}>
            <DateTimePicker
              value={new Date()}
              mode="date"
              display={Platform.OS === "ios" ? "spinner" : "default"}
              onChange={handlePickDate}
              maximumDate={new Date()}
              themeVariant="dark"
              accentColor="#E84855"
            />
          </View>
        )}

        {/* Section divider */}
        <View style={styles.sectionDivider}>
          <View style={styles.sectionLine} />
          <Text style={styles.sectionLabel}>STORY FRAGMENTS</Text>
          <View style={styles.sectionLine} />
        </View>

        {/* Story blocks */}
        <StoryBlockEditor
          blocks={blocks}
          onAdd={(block) => setBlocks((prev) => [...prev, block])}
          onUpdate={(blockId, changes) =>
            setBlocks((prev) =>
              prev.map((b) => (b.id === blockId ? { ...b, ...changes } : b))
            )
          }
          onRemove={(blockId) =>
            setBlocks((prev) => prev.filter((b) => b.id !== blockId))
          }
          onReorder={(newBlocks) => setBlocks(newBlocks)}
        />
      </NestableScrollContainer>

      {/* Save button */}
      <View style={[styles.footer, { paddingBottom }]}>
        <TouchableOpacity
          style={[
            styles.saveBtn,
            {
              backgroundColor: title.trim() ? "#E84855" : "rgba(255,255,255,0.07)",
              shadowColor: title.trim() ? "#E84855" : "transparent",
            },
          ]}
          onPress={handleSave}
          disabled={!title.trim() || isSaving}
          activeOpacity={0.85}
        >
          {isSaving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Text
                style={[
                  styles.saveBtnText,
                  { color: title.trim() ? "#fff" : "rgba(255,255,255,0.3)" },
                ]}
              >
                {isEditing ? "Save Moment" : "Add to Journey"}
              </Text>
              {title.trim() && (
                <Feather
                  name={isEditing ? "check" : "arrow-right"}
                  size={17}
                  color="#fff"
                />
              )}
            </>
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0205" },

  ambientGlow: {
    position: "absolute",
    top: -80,
    alignSelf: "center",
    width: 320,
    height: 260,
    borderRadius: 160,
    backgroundColor: "rgba(232,72,85,0.12)",
    transform: [{ scaleX: 1.4 }],
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: "rgba(255,255,255,0.07)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerProgress: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.35)",
    letterSpacing: 0.4,
  },

  scroll: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 8,
  },

  eyebrow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 20,
  },
  eyebrowLine: {
    width: 18,
    height: 1.5,
    backgroundColor: "rgba(232,72,85,0.5)",
    borderRadius: 1,
  },
  eyebrowText: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(232,72,85,0.7)",
    letterSpacing: 2,
    textTransform: "uppercase",
  },

  titleInput: {
    fontFamily: "Caveat_600SemiBold",
    fontSize: 38,
    color: "rgba(255,255,255,0.92)",
    letterSpacing: -0.5,
    lineHeight: 46,
    marginBottom: 8,
    paddingVertical: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.1)",
    paddingBottom: 10,
  },

  locationInput: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: "rgba(255,255,255,0.55)",
    letterSpacing: 0.3,
    marginTop: 10,
    marginBottom: 16,
    paddingVertical: 0,
  },

  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 32,
  },
  dateInput: {
    flex: 1,
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: "rgba(255,255,255,0.55)",
    letterSpacing: 0.3,
    paddingVertical: 0,
  },
  dateIconBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  datePickerWrap: {
    backgroundColor: "rgba(255,255,255,0.04)",
    borderRadius: 14,
    marginBottom: 20,
    overflow: "hidden",
  },

  sectionDivider: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 16,
  },
  sectionLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(255,255,255,0.09)",
  },
  sectionLabel: {
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.25)",
    letterSpacing: 2,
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
  saveBtn: {
    borderRadius: 16,
    paddingVertical: 17,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  saveBtnText: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: -0.2,
  },
});
