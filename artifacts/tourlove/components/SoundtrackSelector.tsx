/**
 * SoundtrackSelector — cinematic Atmosphere layer for the creator flow.
 *
 * Two paths:
 *  1. Pick a built-in ambient track from the cinematic library
 *  2. Upload a custom audio file and trim a 15s–2min clip
 *
 * Saves soundtrackUrl + soundtrackStartMs + soundtrackEndMs to the tour via
 * PATCH on each confirmed selection.
 */
import { Feather } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import * as Haptics from "expo-haptics";
import { Audio } from "expo-av";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Modal,
  PanResponder,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useUpdateTour } from "@workspace/api-client-react";

import { BUILTIN_SOUNDTRACKS, BuiltinTrack, isBuiltinUrl } from "@/constants/builtinSoundtracks";
import { useColors } from "@/hooks/useColors";
import { getMediaServingUrl, uploadMedia } from "@/utils/uploadMedia";

const LOG = "[SoundtrackSelector]";

// ── Constants ──────────────────────────────────────────────────────────────────
const WAVEFORM_BARS  = 48;
const MIN_CLIP_MS    = 15_000;   // 15 s
const MAX_CLIP_MS    = 120_000;  // 2 min

// ── Helpers ────────────────────────────────────────────────────────────────────
function inferAudioMimeType(fileName: string, hint?: string | null): string {
  const raw = (hint ?? "").toLowerCase().trim();
  if (raw && raw !== "application/octet-stream" && raw !== "audio/x-m4a"
    && raw !== "audio/m4a" && raw !== "audio/caf") return hint!;
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac",
    wav: "audio/wav", ogg: "audio/ogg", flac: "audio/flac", caf: "audio/mp4",
  };
  return map[ext] ?? "audio/mpeg";
}

function fmtMs(ms: number) {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, "0")}`;
}

// Deterministic waveform heights seeded from a string.
function seedBars(seed: string): number[] {
  let h = 5381;
  for (let i = 0; i < seed.length; i++) h = ((h << 5) + h) ^ seed.charCodeAt(i);
  return Array.from({ length: WAVEFORM_BARS }, (_, i) => {
    const v = Math.sin(h * 0.001 + i * 0.618033) * 0.5 + 0.5;
    return Math.max(0.1, Math.min(1, v));
  });
}

// ── Props ──────────────────────────────────────────────────────────────────────
export interface SoundtrackSelectorProps {
  tourId: number | null;
  soundtrackUrl?: string | null;
  soundtrackStartMs?: number | null;
  soundtrackEndMs?: number | null;
  isDisabled?: boolean;
}

// ── Main component ─────────────────────────────────────────────────────────────
export function SoundtrackSelector({
  tourId,
  soundtrackUrl,
  soundtrackStartMs,
  soundtrackEndMs,
  isDisabled = false,
}: SoundtrackSelectorProps) {
  const colors     = useColors();
  const updateTour = useUpdateTour();

  // ── Local state ──────────────────────────────────────────────────────────────
  const [selectedUrl,    setSelectedUrl]    = useState<string | null>(soundtrackUrl ?? null);
  const [selectedStart,  setSelectedStart]  = useState<number | null>(soundtrackStartMs ?? null);
  const [selectedEnd,    setSelectedEnd]    = useState<number | null>(soundtrackEndMs ?? null);
  const [customFileName, setCustomFileName] = useState<string | null>(
    soundtrackUrl && !isBuiltinUrl(soundtrackUrl) ? "Custom file" : null
  );
  const [previewingId,   setPreviewingId]   = useState<string | null>(null);
  const [isSaving,       setIsSaving]       = useState(false);
  const [isUploading,    setIsUploading]    = useState(false);
  const [trimmerVisible, setTrimmerVisible] = useState(false);
  const [trimmerUrl,     setTrimmerUrl]     = useState<string | null>(null);
  const [trimmerDuration,setTrimmerDuration]= useState(0);

  const previewSoundRef = useRef<Audio.Sound | null>(null);
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef      = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; stopPreview(); };
  }, []);

  // Derived display state
  const selectedBuiltin = selectedUrl && isBuiltinUrl(selectedUrl)
    ? (BUILTIN_SOUNDTRACKS.find((t) => t.url === selectedUrl) ?? null)
    : null;
  const hasCustom = !!selectedUrl && !selectedBuiltin;
  const hasClip   = hasCustom && (selectedStart != null || selectedEnd != null);

  // ── Persist ────────────────────────────────────────────────────────────────
  async function save(
    url: string | null,
    startMs: number | null = null,
    endMs: number | null = null,
  ) {
    if (!tourId) return;
    setIsSaving(true);
    try {
      await updateTour.mutateAsync({
        id: tourId,
        data: {
          soundtrackUrl: url,
          soundtrackStartMs: startMs ?? undefined,
          soundtrackEndMs:   endMs   ?? undefined,
        },
      });
      if (mountedRef.current) {
        setSelectedUrl(url);
        setSelectedStart(startMs);
        setSelectedEnd(endMs);
      }
    } catch (e) {
      console.error(`${LOG} save failed:`, e);
      Alert.alert("Save failed", "Could not save your atmosphere choice. Please try again.");
    } finally {
      if (mountedRef.current) setIsSaving(false);
    }
  }

  // ── Preview ────────────────────────────────────────────────────────────────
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
    if (previewingId === track.id) { await stopPreview(); return; }
    await stopPreview();
    if (!mountedRef.current) return;
    setPreviewingId(track.id);
    try {
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
      const { sound } = await Audio.Sound.createAsync(
        { uri: track.url },
        { shouldPlay: true, volume: 0.65 }
      );
      if (!mountedRef.current) { sound.unloadAsync(); return; }
      previewSoundRef.current = sound;
      previewTimerRef.current = setTimeout(() => stopPreview(), 18000);
    } catch {
      if (mountedRef.current) setPreviewingId(null);
    }
  }

  // ── Select built-in ────────────────────────────────────────────────────────
  async function handleSelectTrack(track: BuiltinTrack) {
    stopPreview();
    if (isDisabled) return;
    if (selectedUrl === track.url) {
      setCustomFileName(null);
      await save(null, null, null);
      return;
    }
    setCustomFileName(null);
    await save(track.url, null, null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }

  // ── Custom upload ──────────────────────────────────────────────────────────
  async function handleCustomUpload() {
    if (!tourId || isDisabled) return;
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "audio/*",
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled || !result.assets?.[0]) return;

      const asset   = result.assets[0];
      const mime    = inferAudioMimeType(asset.name, asset.mimeType);
      setIsUploading(true);

      try {
        const objectPath = await uploadMedia(asset.uri, mime, asset.name);
        const resolvedUrl = getMediaServingUrl(objectPath);

        // Load audio to get total duration for the trimmer
        let durationMs = 0;
        try {
          await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
          const { sound, status } = await Audio.Sound.createAsync(
            { uri: resolvedUrl },
            { shouldPlay: false }
          );
          if (status.isLoaded) durationMs = status.durationMillis ?? 0;
          await sound.unloadAsync();
        } catch {
          durationMs = 0;
        }

        if (mountedRef.current) {
          setCustomFileName(asset.name);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

          if (durationMs > MIN_CLIP_MS) {
            // Show trimmer if the track is long enough to warrant clipping
            setTrimmerUrl(objectPath);
            setTrimmerDuration(durationMs);
            setTrimmerVisible(true);
            // Save the raw url first (no clip), trimmer will confirm with clip
            await save(objectPath, null, null);
          } else {
            // Short track — save directly, no clipping
            await save(objectPath, null, null);
          }
        }
      } catch (e) {
        console.error(`${LOG} upload failed:`, e);
        Alert.alert("Upload failed", "Could not upload your audio file. Make sure the file is under 50 MB.");
      } finally {
        if (mountedRef.current) setIsUploading(false);
      }
    } catch (e) {
      console.error(`${LOG} file picker error:`, e);
    }
  }

  // ── Open trimmer for existing custom file ──────────────────────────────────
  async function handleOpenTrimmer() {
    if (!selectedUrl || isDisabled) return;
    const resolvedUrl = isBuiltinUrl(selectedUrl) ? selectedUrl : getMediaServingUrl(selectedUrl);
    let durationMs = 0;
    try {
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
      const { sound, status } = await Audio.Sound.createAsync(
        { uri: resolvedUrl },
        { shouldPlay: false }
      );
      if (status.isLoaded) durationMs = status.durationMillis ?? 0;
      await sound.unloadAsync();
    } catch { durationMs = 0; }

    setTrimmerUrl(selectedUrl);
    setTrimmerDuration(durationMs);
    setTrimmerVisible(true);
  }

  // ── Remove ─────────────────────────────────────────────────────────────────
  async function handleRemove() {
    if (isDisabled) return;
    stopPreview();
    setCustomFileName(null);
    await save(null, null, null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }

  // ── Trimmer confirm ────────────────────────────────────────────────────────
  async function handleTrimmerConfirm(startMs: number, endMs: number) {
    setTrimmerVisible(false);
    if (!trimmerUrl) return;
    await save(trimmerUrl, startMs, endMs);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <>
      <View style={[styles.root, { backgroundColor: colors.card, borderColor: colors.border }]}>

        {/* ── Header ── */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Feather name="music" size={14} color="#E84855" />
            <Text style={[styles.headerTitle, { color: colors.foreground }]}>
              Atmosphere
            </Text>
            <Text style={[styles.optionalTag, { color: colors.mutedForeground, backgroundColor: colors.secondary }]}>
              optional
            </Text>
          </View>
          {isSaving && <ActivityIndicator size="small" color="#E84855" />}
        </View>

        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          Music plays softly throughout the journey, fading under voice and video moments.
        </Text>

        {/* ── Active selection banner ── */}
        {selectedUrl && (
          <View style={[styles.selectionBanner, { backgroundColor: "rgba(232,72,85,0.08)", borderColor: "rgba(232,72,85,0.25)" }]}>
            <View style={styles.selectionLeft}>
              <Feather name="check-circle" size={14} color="#E84855" />
              <Text style={styles.selectionLabel} numberOfLines={1}>
                {selectedBuiltin
                  ? `${selectedBuiltin.emoji}  ${selectedBuiltin.label}`
                  : `🎵  ${customFileName ?? "Custom file"}`}
              </Text>
              {hasClip && selectedStart != null && selectedEnd != null && (
                <View style={[styles.clipBadge, { backgroundColor: "rgba(232,72,85,0.15)" }]}>
                  <Feather name="scissors" size={9} color="#E84855" />
                  <Text style={styles.clipBadgeText}>
                    {fmtMs(selectedStart)}–{fmtMs(selectedEnd)}
                  </Text>
                </View>
              )}
            </View>
            <View style={styles.selectionRight}>
              {hasCustom && !isDisabled && (
                <TouchableOpacity
                  onPress={handleOpenTrimmer}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  style={{ marginRight: 10 }}
                >
                  <Feather name="scissors" size={14} color="#E84855" />
                </TouchableOpacity>
              )}
              {!isDisabled && (
                <TouchableOpacity
                  onPress={handleRemove}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Feather name="x" size={14} color="#E84855" />
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

        {/* ── Library ── */}
        <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
          CINEMATIC LIBRARY
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.trackScroll}
          bounces
        >
          {BUILTIN_SOUNDTRACKS.map((track) => (
            <TrackCard
              key={track.id}
              track={track}
              isSelected={selectedUrl === track.url}
              isPreviewing={previewingId === track.id}
              isSaving={isSaving || isDisabled}
              onSelect={() => handleSelectTrack(track)}
              onPreview={() => handlePreview(track)}
              colors={colors}
            />
          ))}
        </ScrollView>

        {/* ── Divider ── */}
        <View style={styles.orRow}>
          <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
          <Text style={[styles.orText, { color: colors.mutedForeground }]}>or</Text>
          <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
        </View>

        {/* ── Custom upload ── */}
        {hasCustom ? (
          <View style={styles.customRow}>
            <Feather name="headphones" size={13} color="#E84855" />
            <Text style={[styles.customName, { color: colors.foreground }]} numberOfLines={1}>
              {customFileName ?? "Custom file"}
            </Text>
            {!isDisabled && (
              <TouchableOpacity onPress={handleCustomUpload} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Text style={[styles.replaceText, { color: colors.primary }]}>Replace</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <TouchableOpacity
            style={[
              styles.uploadBtn,
              { backgroundColor: colors.background, borderColor: colors.border },
              (isUploading || isDisabled) && { opacity: 0.55 },
            ]}
            onPress={handleCustomUpload}
            disabled={isUploading || isSaving || isDisabled}
            activeOpacity={0.8}
          >
            {isUploading ? (
              <>
                <ActivityIndicator size="small" color="#E84855" />
                <Text style={[styles.uploadText, { color: "#E84855" }]}>Uploading…</Text>
              </>
            ) : (
              <>
                <Feather name="upload" size={13} color={colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.uploadText, { color: colors.primary }]}>
                    Upload your own soundtrack
                  </Text>
                  <Text style={[styles.uploadSub, { color: colors.mutedForeground }]}>
                    MP3 · M4A · AAC · WAV — trim to 15 s – 2 min
                  </Text>
                </View>
              </>
            )}
          </TouchableOpacity>
        )}
      </View>

      {/* ── Clip trimmer modal ── */}
      <ClipTrimmerModal
        visible={trimmerVisible}
        url={trimmerUrl ?? ""}
        totalDurationMs={trimmerDuration}
        initialStartMs={selectedStart ?? 0}
        initialEndMs={selectedEnd ?? Math.min(trimmerDuration, MAX_CLIP_MS)}
        onConfirm={handleTrimmerConfirm}
        onCancel={() => setTrimmerVisible(false)}
        colors={colors}
      />
    </>
  );
}

// ── Track card ─────────────────────────────────────────────────────────────────
function TrackCard({
  track, isSelected, isPreviewing, isSaving, onSelect, onPreview, colors,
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
  const rippleAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isPreviewing) {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.18, duration: 700, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1,    duration: 700, useNativeDriver: true }),
        ])
      );
      loop.start();
      return () => loop.stop();
    } else {
      pulseAnim.setValue(1);
    }
  }, [isPreviewing]);

  // Animated waveform bars for "currently previewing" card
  const barAnims = useRef(
    Array.from({ length: 5 }, () => new Animated.Value(0.3))
  ).current;

  useEffect(() => {
    if (isPreviewing) {
      const loops = barAnims.map((anim, i) =>
        Animated.loop(
          Animated.sequence([
            Animated.delay(i * 90),
            Animated.timing(anim, { toValue: 1,   duration: 280 + i * 40, useNativeDriver: true }),
            Animated.timing(anim, { toValue: 0.2, duration: 300 + i * 40, useNativeDriver: true }),
          ])
        )
      );
      loops.forEach((l) => l.start());
      return () => loops.forEach((l) => l.stop());
    } else {
      barAnims.forEach((a) => a.setValue(0.3));
    }
  }, [isPreviewing]);

  return (
    <TouchableOpacity
      style={[
        styles.card,
        {
          backgroundColor: isSelected
            ? track.tint + "33"
            : colors.card,
          borderColor: isSelected ? track.tint : colors.border,
          borderWidth: isSelected ? 2 : StyleSheet.hairlineWidth,
        },
      ]}
      onPress={onSelect}
      disabled={isSaving}
      activeOpacity={0.78}
    >
      {/* Tinted wash */}
      <View
        style={[
          styles.cardTint,
          { backgroundColor: track.tint, opacity: isSelected ? 0.22 : 0.09 },
        ]}
        pointerEvents="none"
      />

      {/* Emoji */}
      <Text style={styles.cardEmoji}>{track.emoji}</Text>

      {/* Label */}
      <Text
        style={[
          styles.cardLabel,
          { color: isSelected ? "#C23040" : colors.foreground },
        ]}
        numberOfLines={2}
      >
        {track.label}
      </Text>

      {/* Description */}
      <Text
        style={[styles.cardDesc, { color: colors.mutedForeground }]}
        numberOfLines={1}
      >
        {track.description}
      </Text>

      {/* Preview play / animated bars */}
      <Animated.View
        style={[styles.previewBtn, { transform: [{ scale: isPreviewing ? pulseAnim : 1 }] }]}
      >
        <TouchableOpacity
          onPress={onPreview}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          style={[
            styles.previewBtnInner,
            {
              backgroundColor: isPreviewing
                ? "#E84855"
                : "rgba(232,72,85,0.1)",
              borderColor: isPreviewing ? "#E84855" : "rgba(232,72,85,0.25)",
            },
          ]}
        >
          {isPreviewing ? (
            <View style={styles.barRow}>
              {barAnims.map((anim, i) => (
                <Animated.View
                  key={i}
                  style={[
                    styles.bar,
                    { transform: [{ scaleY: anim }] },
                  ]}
                />
              ))}
            </View>
          ) : (
            <Feather name="play" size={10} color="#E84855" />
          )}
        </TouchableOpacity>
      </Animated.View>

      {/* Selected checkmark */}
      {isSelected && (
        <View style={[styles.selectedDot, { backgroundColor: "#E84855" }]}>
          <Feather name="check" size={8} color="#fff" />
        </View>
      )}
    </TouchableOpacity>
  );
}

// ── Clip Trimmer Modal ─────────────────────────────────────────────────────────
function ClipTrimmerModal({
  visible, url, totalDurationMs,
  initialStartMs, initialEndMs,
  onConfirm, onCancel, colors,
}: {
  visible: boolean;
  url: string;
  totalDurationMs: number;
  initialStartMs: number;
  initialEndMs: number;
  onConfirm: (startMs: number, endMs: number) => void;
  onCancel: () => void;
  colors: any;
}) {
  const [startMs, setStartMs] = useState(initialStartMs);
  const [endMs,   setEndMs]   = useState(initialEndMs);
  const [trackW,  setTrackW]  = useState(0);

  const startMsRef = useRef(initialStartMs);
  const endMsRef   = useRef(initialEndMs);

  // Preview within the trimmer
  const [isPreviewing, setIsPreviewing] = useState(false);
  const isPreviewingRef  = useRef(false);   // sync mirror — safe to read inside PanResponder
  const wasPreviewingRef = useRef(false);   // did a drag start while preview was active?
  const previewLockRef   = useRef(false);   // prevents concurrent Sound.createAsync calls
  const startPreviewRef  = useRef<(fromMs: number) => void>(() => {}); // stable fn ref for PanResponder
  const previewRef = useRef<Audio.Sound | null>(null);
  const previewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Reset when opened
  useEffect(() => {
    if (visible) {
      const s = Math.max(0, initialStartMs);
      const e = initialEndMs > 0 ? initialEndMs : Math.min(totalDurationMs, s + MAX_CLIP_MS);
      setStartMs(s);
      setEndMs(e);
      startMsRef.current = s;
      endMsRef.current = e;
    } else {
      stopClipPreview();
    }
  }, [visible]);

  async function stopClipPreview() {
    if (previewTimer.current) { clearTimeout(previewTimer.current); previewTimer.current = null; }
    // Null synchronously so any in-flight startPreviewFromPosition sees no stale instance
    const s = previewRef.current;
    previewRef.current = null;
    isPreviewingRef.current = false;
    setIsPreviewing(false);
    if (s) {
      await s.stopAsync().catch(() => {});
      await s.unloadAsync().catch(() => {});
    }
  }

  // Single entry-point for all preview starts — prevents overlapping Sound instances
  async function startPreviewFromPosition(fromMs: number) {
    if (previewLockRef.current) return;
    previewLockRef.current = true;
    // Stop anything currently playing (synchronous null + async cleanup)
    if (previewTimer.current) { clearTimeout(previewTimer.current); previewTimer.current = null; }
    const old = previewRef.current;
    previewRef.current = null;
    isPreviewingRef.current = false;
    setIsPreviewing(false);
    if (old) { await old.stopAsync().catch(() => {}); await old.unloadAsync().catch(() => {}); }
    try {
      const resolvedUrl = isBuiltinUrl(url) ? url : getMediaServingUrl(url);
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
      const { sound } = await Audio.Sound.createAsync(
        { uri: resolvedUrl },
        { shouldPlay: true, volume: 0.75, positionMillis: fromMs }
      );
      previewRef.current = sound;
      isPreviewingRef.current = true;
      setIsPreviewing(true);
      const clipLen = Math.max(0, endMsRef.current - fromMs);
      previewTimer.current = setTimeout(() => stopClipPreview(), clipLen);
    } catch {
      setIsPreviewing(false);
    } finally {
      previewLockRef.current = false;
    }
  }

  // Keep PanResponder closures pointing at the latest implementation without re-creating them
  startPreviewRef.current = startPreviewFromPosition;

  async function handleClipPreview() {
    if (isPreviewing) { await stopClipPreview(); return; }
    await startPreviewFromPosition(startMsRef.current);
  }

  // ── Waveform bars from URL seed ──────────────────────────────────────────
  const bars = useMemo(() => seedBars(url), [url]);

  // ── PanResponder for start handle ───────────────────────────────────────
  const startHandleX = useRef(0);
  const startPan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          // Capture whether preview was running, then stop it — drag is about to change the clip
          wasPreviewingRef.current = isPreviewingRef.current;
          if (isPreviewingRef.current) stopClipPreview();
          startHandleX.current = (startMsRef.current / Math.max(1, totalDurationMs)) * trackW;
        },
        onPanResponderMove: (_, gs) => {
          if (!trackW) return;
          const newX  = Math.max(0, Math.min(trackW, startHandleX.current + gs.dx));
          const newMs = Math.round((newX / trackW) * totalDurationMs);
          const clamped = Math.max(0, Math.min(newMs, endMsRef.current - MIN_CLIP_MS));
          startMsRef.current = clamped;
          setStartMs(clamped);
        },
        onPanResponderRelease: () => {
          // If preview was playing before the drag, restart it from the new start position
          if (wasPreviewingRef.current) {
            wasPreviewingRef.current = false;
            startPreviewRef.current(startMsRef.current);
          }
        },
      }),
    [trackW, totalDurationMs]
  );

  // ── PanResponder for end handle ─────────────────────────────────────────
  const endHandleX = useRef(0);
  const endPan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          // Same stop-on-drag pattern as the start handle
          wasPreviewingRef.current = isPreviewingRef.current;
          if (isPreviewingRef.current) stopClipPreview();
          endHandleX.current = (endMsRef.current / Math.max(1, totalDurationMs)) * trackW;
        },
        onPanResponderMove: (_, gs) => {
          if (!trackW) return;
          const newX  = Math.max(0, Math.min(trackW, endHandleX.current + gs.dx));
          const newMs = Math.round((newX / trackW) * totalDurationMs);
          const maxEnd = Math.min(totalDurationMs, startMsRef.current + MAX_CLIP_MS);
          const clamped = Math.max(startMsRef.current + MIN_CLIP_MS, Math.min(newMs, maxEnd));
          endMsRef.current = clamped;
          setEndMs(clamped);
        },
        onPanResponderRelease: () => {
          // Restart preview from start of the newly-defined clip window
          if (wasPreviewingRef.current) {
            wasPreviewingRef.current = false;
            startPreviewRef.current(startMsRef.current);
          }
        },
      }),
    [trackW, totalDurationMs]
  );

  // Handle positions as percentages
  const startPct = totalDurationMs > 0 ? startMs / totalDurationMs : 0;
  const endPct   = totalDurationMs > 0 ? endMs   / totalDurationMs : 1;
  const clipDuration = endMs - startMs;
  const clipOk = clipDuration >= MIN_CLIP_MS && clipDuration <= MAX_CLIP_MS;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onCancel}
    >
      <View style={styles.modalOverlay}>
        <View style={[styles.modalSheet, { backgroundColor: colors.background }]}>

          {/* Handle bar */}
          <View style={styles.sheetHandle} />

          {/* Title */}
          <Text style={[styles.trimTitle, { color: colors.foreground }]}>
            Trim Your Soundtrack
          </Text>
          <Text style={[styles.trimSubtitle, { color: colors.mutedForeground }]}>
            Drag the handles to choose a clip between 15 s and 2 min.
          </Text>

          {/* Duration stats */}
          <View style={[styles.trimStats, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.trimStat}>
              <Text style={[styles.trimStatLabel, { color: colors.mutedForeground }]}>Start</Text>
              <Text style={[styles.trimStatValue, { color: colors.foreground }]}>{fmtMs(startMs)}</Text>
            </View>
            <View style={[styles.trimStatDivider, { backgroundColor: colors.border }]} />
            <View style={styles.trimStat}>
              <Text style={[styles.trimStatLabel, { color: colors.mutedForeground }]}>Clip length</Text>
              <Text style={[
                styles.trimStatValue,
                { color: clipOk ? "#E84855" : colors.mutedForeground },
              ]}>
                {fmtMs(clipDuration)}
              </Text>
            </View>
            <View style={[styles.trimStatDivider, { backgroundColor: colors.border }]} />
            <View style={styles.trimStat}>
              <Text style={[styles.trimStatLabel, { color: colors.mutedForeground }]}>End</Text>
              <Text style={[styles.trimStatValue, { color: colors.foreground }]}>{fmtMs(endMs)}</Text>
            </View>
          </View>

          {/* Waveform + handles */}
          <View
            style={[styles.waveformContainer, { backgroundColor: colors.card, borderColor: colors.border }]}
            onLayout={(e) => setTrackW(e.nativeEvent.layout.width - 32)}
          >
            {/* Bars */}
            <View style={styles.waveformInner}>
              {bars.map((h, i) => {
                const pct = i / WAVEFORM_BARS;
                const inClip = pct >= startPct && pct <= endPct;
                return (
                  <View
                    key={i}
                    style={[
                      styles.waveBar,
                      {
                        height: `${Math.round(h * 100)}%`,
                        backgroundColor: inClip
                          ? "#E84855"
                          : colors.border,
                        opacity: inClip ? 0.9 : 0.4,
                      },
                    ]}
                  />
                );
              })}

              {/* Selected region overlay */}
              <View
                style={[
                  styles.clipRegion,
                  {
                    left: `${startPct * 100}%`,
                    right: `${(1 - endPct) * 100}%`,
                    backgroundColor: "rgba(232,72,85,0.08)",
                    borderColor: "rgba(232,72,85,0.3)",
                  },
                ]}
                pointerEvents="none"
              />

              {/* Start handle */}
              <View
                style={[styles.handle, styles.handleLeft, { left: `${startPct * 100}%` }]}
                {...startPan.panHandlers}
              >
                <View style={[styles.handleBar, { backgroundColor: "#E84855" }]} />
                <View style={[styles.handleKnob, { backgroundColor: "#E84855" }]}>
                  <Feather name="chevrons-right" size={8} color="#fff" />
                </View>
              </View>

              {/* End handle */}
              <View
                style={[styles.handle, styles.handleRight, { left: `${endPct * 100}%` }]}
                {...endPan.panHandlers}
              >
                <View style={[styles.handleBar, { backgroundColor: "#E84855" }]} />
                <View style={[styles.handleKnob, { backgroundColor: "#E84855" }]}>
                  <Feather name="chevrons-left" size={8} color="#fff" />
                </View>
              </View>
            </View>

            {/* Timeline labels */}
            <View style={styles.timelineLabels}>
              <Text style={[styles.timelineLabel, { color: colors.mutedForeground }]}>0:00</Text>
              <Text style={[styles.timelineLabel, { color: colors.mutedForeground }]}>
                {fmtMs(totalDurationMs)}
              </Text>
            </View>
          </View>

          {/* Validation hint */}
          {!clipOk && (
            <Text style={[styles.trimHint, { color: "#E84855" }]}>
              {clipDuration < MIN_CLIP_MS
                ? `Clip too short — minimum ${fmtMs(MIN_CLIP_MS)}`
                : `Clip too long — maximum ${fmtMs(MAX_CLIP_MS)}`}
            </Text>
          )}

          {/* Preview clip button */}
          <TouchableOpacity
            style={[
              styles.trimPreviewBtn,
              { backgroundColor: colors.card, borderColor: colors.border },
              !clipOk && { opacity: 0.5 },
            ]}
            onPress={handleClipPreview}
            disabled={!clipOk}
            activeOpacity={0.8}
          >
            <Feather name={isPreviewing ? "pause" : "play"} size={15} color="#E84855" />
            <Text style={[styles.trimPreviewText, { color: colors.foreground }]}>
              {isPreviewing ? "Pause preview" : "Preview clip"}
            </Text>
          </TouchableOpacity>

          {/* Confirm / cancel */}
          <View style={styles.trimActions}>
            <TouchableOpacity
              style={[styles.trimCancelBtn, { borderColor: colors.border }]}
              onPress={onCancel}
            >
              <Text style={[styles.trimCancelText, { color: colors.mutedForeground }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.trimConfirmBtn,
                { backgroundColor: clipOk ? "#E84855" : colors.muted },
              ]}
              onPress={() => clipOk && onConfirm(startMs, endMs)}
              disabled={!clipOk}
              activeOpacity={0.85}
            >
              <Text style={[styles.trimConfirmText, { color: clipOk ? "#fff" : colors.mutedForeground }]}>
                Use this clip
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  // Root
  root: {
    width: "100%",
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 14,
    gap: 12,
    overflow: "hidden",
  },

  // Header
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  headerTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  optionalTag: {
    fontSize: 10,
    fontFamily: "Inter_500Medium",
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },

  // Subtitle
  subtitle: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    lineHeight: 17,
    paddingHorizontal: 16,
  },

  // Selection banner
  selectionBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  selectionLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: 7 },
  selectionLabel: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: "#C23040",
  },
  selectionRight: { flexDirection: "row", alignItems: "center" },
  clipBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  clipBadgeText: {
    fontSize: 9,
    fontFamily: "Inter_600SemiBold",
    color: "#E84855",
  },

  // Section label
  sectionLabel: {
    fontSize: 9.5,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 0.9,
    paddingHorizontal: 16,
  },

  // Track scroll
  trackScroll: {
    paddingHorizontal: 16,
    gap: 10,
    paddingBottom: 2,
  },

  // Card
  card: {
    width: 120,
    height: 116,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    padding: 10,
    gap: 3,
    overflow: "hidden",
    position: "relative",
  },
  cardTint: { ...StyleSheet.absoluteFillObject },
  cardEmoji: { fontSize: 28, lineHeight: 34 },
  cardLabel: { fontSize: 11.5, fontFamily: "Inter_600SemiBold", textAlign: "center", lineHeight: 15 },
  cardDesc:  { fontSize: 9.5, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 13 },

  previewBtn: { position: "absolute", bottom: 7, right: 7 },
  previewBtnInner: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  barRow: { flexDirection: "row", alignItems: "center", gap: 2, height: 12 },
  bar:    { width: 2, borderRadius: 1, backgroundColor: "#fff", height: "100%" },

  selectedDot: {
    position: "absolute",
    top: 7,
    left: 7,
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },

  // Or divider
  orRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16 },
  dividerLine: { flex: 1, height: StyleSheet.hairlineWidth },
  orText: { fontSize: 11, fontFamily: "Inter_400Regular" },

  // Custom row
  customRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
  },
  customName: { flex: 1, fontSize: 13, fontFamily: "Inter_400Regular" },
  replaceText: { fontSize: 13, fontFamily: "Inter_500Medium" },

  // Upload button
  uploadBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  uploadText: { fontSize: 13.5, fontFamily: "Inter_500Medium" },
  uploadSub:  { fontSize: 11, fontFamily: "Inter_400Regular", marginTop: 1 },

  // ── Trimmer modal ──────────────────────────────────────────────────────────
  modalOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.42)",
  },
  modalSheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === "ios" ? 36 : 24,
    gap: 14,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#D0D0D0",
    alignSelf: "center",
    marginBottom: 4,
  },
  trimTitle:    { fontSize: 18, fontFamily: "Inter_700Bold" },
  trimSubtitle: { fontSize: 13, fontFamily: "Inter_400Regular", lineHeight: 18, marginTop: -4 },

  trimStats: {
    flexDirection: "row",
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  trimStat: { flex: 1, alignItems: "center", paddingVertical: 10, gap: 2 },
  trimStatLabel: { fontSize: 10, fontFamily: "Inter_400Regular" },
  trimStatValue: { fontSize: 16, fontFamily: "Inter_700Bold" },
  trimStatDivider: { width: StyleSheet.hairlineWidth },

  waveformContainer: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
    overflow: "visible",
  },
  waveformInner: {
    height: 72,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    position: "relative",
  },
  waveBar: {
    flex: 1,
    borderRadius: 2,
    minWidth: 2,
  },
  clipRegion: {
    position: "absolute",
    top: -4,
    bottom: -4,
    borderWidth: 1.5,
    borderRadius: 6,
  },
  handle: {
    position: "absolute",
    top: -10,
    bottom: -10,
    width: 28,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  handleLeft:  { marginLeft: -14 },
  handleRight: { marginLeft: -14 },
  handleBar: {
    width: 3,
    position: "absolute",
    top: 0,
    bottom: 0,
    borderRadius: 2,
  },
  handleKnob: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  timelineLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 6,
  },
  timelineLabel: { fontSize: 10, fontFamily: "Inter_400Regular" },

  trimHint: { fontSize: 12, fontFamily: "Inter_400Regular", textAlign: "center" },

  trimPreviewBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 11,
  },
  trimPreviewText: { fontSize: 14, fontFamily: "Inter_500Medium" },

  trimActions: { flexDirection: "row", gap: 10 },
  trimCancelBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    borderWidth: 1.5,
    paddingVertical: 13,
  },
  trimCancelText: { fontSize: 14, fontFamily: "Inter_500Medium" },
  trimConfirmBtn: {
    flex: 2,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    paddingVertical: 13,
  },
  trimConfirmText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
});
