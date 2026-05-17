/**
 * SoundtrackSelector
 *
 * Lets the creator choose the emotional tone of their memory experience.
 * Two paths:
 *  1. Pick a built-in ambient track from the library (no upload needed)
 *  2. Upload a custom audio file (.mp3 / .m4a / .aac / .wav)
 *
 * Saves immediately to the tour via PATCH on each selection change.
 */
import { Feather } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import * as Haptics from "expo-haptics";
import { Audio } from "expo-av";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useUpdateTour } from "@workspace/api-client-react";

import { BUILTIN_SOUNDTRACKS, BuiltinTrack, isBuiltinUrl } from "@/constants/builtinSoundtracks";
import { useColors } from "@/hooks/useColors";
import { uploadMedia } from "@/utils/uploadMedia";

const LOG = "[SoundtrackSelector]";

// ── MIME type inference ───────────────────────────────────────────────────────
function inferAudioMimeType(fileName: string, hint?: string | null): string {
  const raw = (hint ?? "").toLowerCase().trim();
  // If the hint is useful, normalise it
  if (raw && raw !== "application/octet-stream" && raw !== "audio/x-m4a" && raw !== "audio/m4a" && raw !== "audio/caf") {
    return hint!;
  }
  // Infer from file extension
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    mp3:  "audio/mpeg",
    m4a:  "audio/mp4",   // iOS AVFoundation requires audio/mp4 for M4A
    aac:  "audio/aac",
    wav:  "audio/wav",
    ogg:  "audio/ogg",
    flac: "audio/flac",
    caf:  "audio/mp4",   // Core Audio Format → treat as MP4 container
  };
  const inferred = map[ext] ?? "audio/mpeg";
  console.log(`${LOG} inferAudioMimeType: ext="${ext}" hint="${hint}" → "${inferred}"`);
  return inferred;
}

// ── Props ─────────────────────────────────────────────────────────────────────
interface Props {
  tourId: number | null;
  soundtrackUrl?: string | null;
}

// ── Component ─────────────────────────────────────────────────────────────────
export function SoundtrackSelector({ tourId, soundtrackUrl }: Props) {
  const colors = useColors();
  const updateTour = useUpdateTour();

  // Derive initial selection state from the stored URL
  const initialBuiltin = soundtrackUrl && isBuiltinUrl(soundtrackUrl)
    ? (BUILTIN_SOUNDTRACKS.find((t) => t.url === soundtrackUrl) ?? null)
    : null;
  const initialCustomName = soundtrackUrl && !isBuiltinUrl(soundtrackUrl) && soundtrackUrl
    ? "Custom file"
    : null;

  const [selectedUrl, setSelectedUrl]       = useState<string | null>(soundtrackUrl ?? null);
  const [customFileName, setCustomFileName] = useState<string | null>(initialCustomName);
  const [previewingId, setPreviewingId]     = useState<string | null>(null);
  const [isSaving, setIsSaving]             = useState(false);
  const [isUploading, setIsUploading]       = useState(false);

  const previewSoundRef  = useRef<Audio.Sound | null>(null);
  const previewTimerRef  = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef       = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopPreview();
    };
  }, []);

  // Derive display state
  const selectedBuiltin = selectedUrl && isBuiltinUrl(selectedUrl)
    ? (BUILTIN_SOUNDTRACKS.find((t) => t.url === selectedUrl) ?? null)
    : null;
  const hasCustom = !!selectedUrl && !selectedBuiltin;

  // ── Persist to tour ─────────────────────────────────────────────────────────
  async function save(url: string | null) {
    if (!tourId) return;
    setIsSaving(true);
    try {
      console.log(`${LOG} saving soundtrackUrl="${url}" to tourId=${tourId}`);
      await updateTour.mutateAsync({ id: tourId, data: { soundtrackUrl: url } });
      if (mountedRef.current) setSelectedUrl(url);
      console.log(`${LOG} save success`);
    } catch (e) {
      console.error(`${LOG} save failed:`, e);
      Alert.alert("Save failed", "Could not save your soundtrack choice.");
    } finally {
      if (mountedRef.current) setIsSaving(false);
    }
  }

  // ── Preview ─────────────────────────────────────────────────────────────────
  async function stopPreview() {
    if (previewTimerRef.current) { clearTimeout(previewTimerRef.current); previewTimerRef.current = null; }
    if (previewSoundRef.current) {
      const s = previewSoundRef.current;
      previewSoundRef.current = null;
      await s.stopAsync().catch(() => {});
      await s.unloadAsync().catch(() => {});
    }
    if (mountedRef.current) setPreviewingId(null);
  }

  async function handlePreview(track: BuiltinTrack) {
    if (previewingId === track.id) {
      await stopPreview();
      return;
    }
    await stopPreview();
    if (!mountedRef.current) return;
    setPreviewingId(track.id);
    try {
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
      const { sound } = await Audio.Sound.createAsync(
        { uri: track.url },
        { shouldPlay: true, volume: 0.7 }
      );
      if (!mountedRef.current) { sound.unloadAsync(); return; }
      previewSoundRef.current = sound;
      // Auto-stop after 20 seconds
      previewTimerRef.current = setTimeout(() => { stopPreview(); }, 20000);
    } catch (e) {
      console.error(`${LOG} preview failed:`, e);
      if (mountedRef.current) setPreviewingId(null);
    }
  }

  // ── Select built-in track ───────────────────────────────────────────────────
  async function handleSelectTrack(track: BuiltinTrack) {
    stopPreview();
    if (selectedUrl === track.url) {
      // Deselect
      setCustomFileName(null);
      await save(null);
      return;
    }
    setCustomFileName(null);
    await save(track.url);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }

  // ── Custom upload ───────────────────────────────────────────────────────────
  async function handleCustomUpload() {
    if (!tourId) return;
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "audio/*",
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (result.canceled || !result.assets?.[0]) return;

      const asset = result.assets[0];
      console.log(`${LOG} picked: name="${asset.name}" mimeType="${asset.mimeType}" size=${asset.size} uri="${asset.uri.slice(0, 60)}..."`);

      const mimeType = inferAudioMimeType(asset.name, asset.mimeType);
      console.log(`${LOG} using mimeType="${mimeType}"`);

      setIsUploading(true);
      try {
        const objectPath = await uploadMedia(asset.uri, mimeType, asset.name);
        console.log(`${LOG} upload done → objectPath="${objectPath}"`);

        await save(objectPath);
        if (mountedRef.current) setCustomFileName(asset.name);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch (e) {
        console.error(`${LOG} upload failed:`, e);
        Alert.alert(
          "Upload failed",
          "Could not upload your audio file. Make sure the file is smaller than 50 MB and try again."
        );
      } finally {
        if (mountedRef.current) setIsUploading(false);
      }
    } catch (e) {
      console.error(`${LOG} file picker error:`, e);
    }
  }

  // ── Remove soundtrack ───────────────────────────────────────────────────────
  async function handleRemove() {
    stopPreview();
    setCustomFileName(null);
    await save(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <View style={[styles.root, { backgroundColor: colors.card, borderColor: colors.border }]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Feather name="music" size={15} color="#E84855" />
          <Text style={[styles.headerTitle, { color: colors.foreground }]}>
            Ambient Soundtrack
          </Text>
        </View>
        <View style={styles.headerRight}>
          {isSaving && <ActivityIndicator size="small" color="#E84855" style={{ marginRight: 6 }} />}
          <Text style={[styles.optionalBadge, { color: colors.mutedForeground }]}>optional</Text>
        </View>
      </View>

      <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
        Choose the emotional tone for this journey. Music plays softly throughout,
        fading when voice or video moments play.
      </Text>

      {/* Currently selected indicator */}
      {selectedUrl && (
        <View style={[styles.selectionBanner, { backgroundColor: "#FFF0EE", borderColor: "#E84855" }]}>
          <Feather name="check-circle" size={14} color="#E84855" />
          <Text style={styles.selectionLabel} numberOfLines={1}>
            {selectedBuiltin
              ? `${selectedBuiltin.emoji}  ${selectedBuiltin.label}`
              : `🎵  ${customFileName ?? "Custom soundtrack"}`}
          </Text>
          <TouchableOpacity onPress={handleRemove} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Feather name="x" size={14} color="#E84855" />
          </TouchableOpacity>
        </View>
      )}

      {/* Library label */}
      <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
        BUILT-IN LIBRARY
      </Text>

      {/* Horizontal track cards */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.trackScroll}
        bounces
      >
        {BUILTIN_SOUNDTRACKS.map((track) => {
          const isSelected = selectedUrl === track.url;
          const isPreviewing = previewingId === track.id;

          return (
            <TrackCard
              key={track.id}
              track={track}
              isSelected={isSelected}
              isPreviewing={isPreviewing}
              isSaving={isSaving}
              onSelect={() => handleSelectTrack(track)}
              onPreview={() => handlePreview(track)}
              colors={colors}
            />
          );
        })}
      </ScrollView>

      {/* Divider */}
      <View style={[styles.divider, { borderColor: colors.border }]}>
        <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
        <Text style={[styles.dividerText, { color: colors.mutedForeground }]}>or</Text>
        <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
      </View>

      {/* Custom upload */}
      {hasCustom ? (
        <View style={styles.customDone}>
          <View style={styles.customFile}>
            <Feather name="headphones" size={14} color="#E84855" />
            <Text style={[styles.customFileName, { color: colors.foreground }]} numberOfLines={1}>
              {customFileName ?? "Custom file"}
            </Text>
          </View>
          <TouchableOpacity
            onPress={handleCustomUpload}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={[styles.replaceText, { color: colors.primary }]}>Replace</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity
          style={[
            styles.uploadBtn,
            { backgroundColor: colors.secondary, borderColor: colors.border },
            isUploading && { opacity: 0.6 },
          ]}
          onPress={handleCustomUpload}
          disabled={isUploading || isSaving}
          activeOpacity={0.8}
        >
          {isUploading ? (
            <>
              <ActivityIndicator size="small" color="#E84855" />
              <Text style={[styles.uploadText, { color: "#E84855" }]}>Uploading…</Text>
            </>
          ) : (
            <>
              <Feather name="upload" size={14} color={colors.primary} />
              <Text style={[styles.uploadText, { color: colors.primary }]}>
                Upload your own file
              </Text>
              <Text style={[styles.uploadSub, { color: colors.mutedForeground }]}>
                MP3 · M4A · AAC · WAV
              </Text>
            </>
          )}
        </TouchableOpacity>
      )}
    </View>
  );
}

// ── Track card ────────────────────────────────────────────────────────────────
function TrackCard({
  track,
  isSelected,
  isPreviewing,
  isSaving,
  onSelect,
  onPreview,
  colors,
}: {
  track: BuiltinTrack;
  isSelected: boolean;
  isPreviewing: boolean;
  isSaving: boolean;
  onSelect: () => void;
  onPreview: () => void;
  colors: any;
}) {
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (isPreviewing) {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.12, duration: 600, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
        ])
      );
      loop.start();
      return () => loop.stop();
    } else {
      pulseAnim.setValue(1);
    }
  }, [isPreviewing]);

  return (
    <TouchableOpacity
      style={[
        styles.card,
        {
          backgroundColor: isSelected ? "#FFF0EE" : colors.card,
          borderColor: isSelected ? "#E84855" : colors.border,
          borderWidth: isSelected ? 2 : 1,
        },
      ]}
      onPress={onSelect}
      disabled={isSaving}
      activeOpacity={0.82}
    >
      {/* Tint shimmer for visual warmth */}
      <View
        style={[
          styles.cardTint,
          { backgroundColor: track.tint, opacity: isSelected ? 0.18 : 0.07 },
        ]}
        pointerEvents="none"
      />

      {/* Emoji */}
      <Text style={styles.cardEmoji}>{track.emoji}</Text>

      {/* Label */}
      <Text
        style={[
          styles.cardLabel,
          { color: isSelected ? "#E84855" : colors.foreground },
        ]}
        numberOfLines={2}
      >
        {track.label}
      </Text>

      {/* Preview button */}
      <Animated.View
        style={[styles.previewBtn, { transform: [{ scale: isPreviewing ? pulseAnim : 1 }] }]}
      >
        <TouchableOpacity
          onPress={onPreview}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          style={[
            styles.previewBtnInner,
            {
              backgroundColor: isPreviewing ? "#E84855" : "rgba(232,72,85,0.12)",
              borderColor: isPreviewing ? "#E84855" : "rgba(232,72,85,0.3)",
            },
          ]}
        >
          <Feather
            name={isPreviewing ? "pause" : "play"}
            size={10}
            color={isPreviewing ? "#fff" : "#E84855"}
          />
        </TouchableOpacity>
      </Animated.View>

      {/* Selected checkmark */}
      {isSelected && (
        <View style={styles.selectedDot}>
          <Feather name="check" size={9} color="#fff" />
        </View>
      )}
    </TouchableOpacity>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  root: {
    width: "100%",
    borderRadius: 20,
    borderWidth: 1.5,
    paddingVertical: 16,
    gap: 12,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  headerTitle: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  headerRight: { flexDirection: "row", alignItems: "center" },
  optionalBadge: { fontSize: 11, fontFamily: "Inter_400Regular" },
  subtitle: {
    fontSize: 12.5,
    fontFamily: "Inter_400Regular",
    lineHeight: 17,
    paddingHorizontal: 16,
  },
  selectionBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  selectionLabel: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: "#E84855",
  },
  sectionLabel: {
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 0.8,
    paddingHorizontal: 16,
  },
  trackScroll: {
    paddingHorizontal: 16,
    gap: 10,
    flexDirection: "row",
    paddingBottom: 4,
  },
  card: {
    width: 112,
    height: 100,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    padding: 10,
    gap: 4,
    overflow: "hidden",
    position: "relative",
  },
  cardTint: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 16,
  },
  cardEmoji: { fontSize: 26 },
  cardLabel: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    textAlign: "center",
    lineHeight: 14,
  },
  previewBtn: {
    position: "absolute",
    bottom: 8,
    right: 8,
  },
  previewBtnInner: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  selectedDot: {
    position: "absolute",
    top: 7,
    right: 7,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#E84855",
    alignItems: "center",
    justifyContent: "center",
  },
  divider: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
  },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { fontSize: 12, fontFamily: "Inter_400Regular" },
  uploadBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  uploadText: { fontSize: 14, fontFamily: "Inter_500Medium" },
  uploadSub: { fontSize: 11, fontFamily: "Inter_400Regular" },
  customDone: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 16,
  },
  customFile: { flex: 1, flexDirection: "row", alignItems: "center", gap: 6 },
  customFileName: { flex: 1, fontSize: 13, fontFamily: "Inter_400Regular" },
  replaceText: { fontSize: 13, fontFamily: "Inter_500Medium" },
});
