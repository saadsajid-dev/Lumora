/**
 * SoundtrackSelector — cinematic Atmosphere layer for the creator flow.
 *
 * Upload-only path: pick a custom audio file and trim a 15s–2min clip.
 * Saves soundtrackUrl + soundtrackStartMs + soundtrackEndMs to the tour via
 * PATCH on each confirmed selection.
 */
import { Feather } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import * as Haptics from "expo-haptics";
import { Audio } from "expo-av";
import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useUpdateTour } from "@workspace/api-client-react";

import { getMediaServingUrl, uploadMedia } from "@/utils/uploadMedia";

const LOG  = "[SoundtrackSelector]";
const CORAL = "#E84855";

// ── Constants ──────────────────────────────────────────────────────────────────
const WAVEFORM_BARS = 48;
const MIN_CLIP_MS   = 15_000;   // 15 s
const MAX_CLIP_MS   = 120_000;  // 2 min

// ── Helpers ────────────────────────────────────────────────────────────────────
function inferAudioMimeType(fileName: string, hint?: string | null): string {
  const raw = (hint ?? "").toLowerCase().trim();
  if (raw && raw !== "application/octet-stream" && raw !== "audio/x-m4a"
    && raw !== "audio/m4a" && raw !== "audio/caf") return hint!;
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac",
    wav: "audio/wav",  ogg: "audio/ogg", flac: "audio/flac", caf: "audio/mp4",
  };
  return map[ext] ?? "audio/mpeg";
}

function fmtMs(ms: number) {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, "0")}`;
}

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
  const updateTour = useUpdateTour();

  const [selectedUrl,    setSelectedUrl]    = useState<string | null>(soundtrackUrl ?? null);
  const [selectedStart,  setSelectedStart]  = useState<number | null>(soundtrackStartMs ?? null);
  const [selectedEnd,    setSelectedEnd]    = useState<number | null>(soundtrackEndMs ?? null);
  const [customFileName, setCustomFileName] = useState<string | null>(
    soundtrackUrl ? "Custom file" : null
  );
  const [isSaving,       setIsSaving]       = useState(false);
  const [isUploading,    setIsUploading]    = useState(false);
  const [trimmerVisible, setTrimmerVisible] = useState(false);
  const [trimmerUrl,     setTrimmerUrl]     = useState<string | null>(null);
  const [trimmerDuration, setTrimmerDuration] = useState(0);

  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const hasSelection = !!selectedUrl;
  const hasClip      = hasSelection && (selectedStart != null || selectedEnd != null);

  // ── Persist ────────────────────────────────────────────────────────────────
  async function save(
    url: string | null,
    startMs: number | null = null,
    endMs:   number | null = null,
  ) {
    if (!tourId) return;
    setIsSaving(true);
    try {
      await updateTour.mutateAsync({
        id: tourId,
        data: {
          soundtrackUrl:    url,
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

      const asset = result.assets[0];
      const mime  = inferAudioMimeType(asset.name, asset.mimeType);
      setIsUploading(true);

      try {
        const objectPath   = await uploadMedia(asset.uri, mime, asset.name);
        const resolvedUrl  = getMediaServingUrl(objectPath);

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

        if (mountedRef.current) {
          setCustomFileName(asset.name);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

          if (durationMs > MIN_CLIP_MS) {
            setTrimmerUrl(objectPath);
            setTrimmerDuration(durationMs);
            setTrimmerVisible(true);
            await save(objectPath, null, null);
          } else {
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
    const resolvedUrl = getMediaServingUrl(selectedUrl);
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
      <View style={styles.root}>

        {/* ── Header ── */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Feather name="music" size={13} color="rgba(255,255,255,0.35)" />
            <Text style={styles.headerTitle}>Atmosphere</Text>
            <Text style={styles.optionalTag}>optional</Text>
          </View>
          {isSaving && <ActivityIndicator size="small" color={CORAL} />}
        </View>

        {/* ── Active selection banner ── */}
        {hasSelection && (
          <View style={styles.selectionBanner}>
            <View style={styles.selectionLeft}>
              <Feather name="check-circle" size={13} color={CORAL} />
              <Text style={styles.selectionLabel} numberOfLines={1}>
                {`🎵  ${customFileName ?? "Custom soundtrack"}`}
              </Text>
              {hasClip && selectedStart != null && selectedEnd != null && (
                <View style={styles.clipBadge}>
                  <Feather name="scissors" size={9} color={CORAL} />
                  <Text style={styles.clipBadgeText}>
                    {fmtMs(selectedStart)}–{fmtMs(selectedEnd)}
                  </Text>
                </View>
              )}
            </View>
            <View style={styles.selectionRight}>
              {!isDisabled && (
                <TouchableOpacity
                  onPress={handleOpenTrimmer}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  style={{ marginRight: 12 }}
                >
                  <Feather name="scissors" size={14} color={CORAL} />
                </TouchableOpacity>
              )}
              {!isDisabled && (
                <TouchableOpacity
                  onPress={handleRemove}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Feather name="x" size={14} color={CORAL} />
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

        {/* ── Upload button / replace row ── */}
        {hasSelection ? (
          !isDisabled && (
            <View style={styles.customRow}>
              <Feather name="headphones" size={13} color="rgba(255,255,255,0.3)" />
              <Text style={styles.customName} numberOfLines={1}>
                {customFileName ?? "Custom file"}
              </Text>
              <TouchableOpacity
                onPress={handleCustomUpload}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.replaceText}>Replace</Text>
              </TouchableOpacity>
            </View>
          )
        ) : (
          <TouchableOpacity
            style={[styles.uploadBtn, (isUploading || isDisabled) && { opacity: 0.55 }]}
            onPress={handleCustomUpload}
            disabled={isUploading || isSaving || isDisabled}
            activeOpacity={0.8}
          >
            {isUploading ? (
              <>
                <ActivityIndicator size="small" color={CORAL} />
                <Text style={styles.uploadText}>Uploading…</Text>
              </>
            ) : (
              <>
                <Feather name="upload" size={13} color={CORAL} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.uploadText}>Add your own soundtrack</Text>
                  <Text style={styles.uploadSub}>MP3 · M4A · AAC · WAV — trim to 15 s–2 min</Text>
                </View>
                <Feather name="chevron-right" size={13} color="rgba(255,255,255,0.18)" />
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
      />
    </>
  );
}

// ── Clip Trimmer Modal ─────────────────────────────────────────────────────────
function ClipTrimmerModal({
  visible, url, totalDurationMs,
  initialStartMs, initialEndMs,
  onConfirm, onCancel,
}: {
  visible: boolean;
  url: string;
  totalDurationMs: number;
  initialStartMs: number;
  initialEndMs: number;
  onConfirm: (startMs: number, endMs: number) => void;
  onCancel: () => void;
}) {
  const [startMs, setStartMs] = useState(initialStartMs);
  const [endMs,   setEndMs]   = useState(initialEndMs);
  const [trackW,  setTrackW]  = useState(0);

  const startMsRef = useRef(initialStartMs);
  const endMsRef   = useRef(initialEndMs);

  const [isPreviewing, setIsPreviewing] = useState(false);
  const isPreviewingRef  = useRef(false);
  const wasPreviewingRef = useRef(false);
  const previewLockRef   = useRef(false);
  const startPreviewRef  = useRef<(fromMs: number) => void>(() => {});
  const previewRef = useRef<Audio.Sound | null>(null);
  const previewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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
    const s = previewRef.current;
    previewRef.current = null;
    isPreviewingRef.current = false;
    setIsPreviewing(false);
    if (s) {
      await s.stopAsync().catch(() => {});
      await s.unloadAsync().catch(() => {});
    }
  }

  async function startPreviewFromPosition(fromMs: number) {
    if (previewLockRef.current) return;
    previewLockRef.current = true;
    if (previewTimer.current) { clearTimeout(previewTimer.current); previewTimer.current = null; }
    const old = previewRef.current;
    previewRef.current = null;
    isPreviewingRef.current = false;
    setIsPreviewing(false);
    if (old) { await old.stopAsync().catch(() => {}); await old.unloadAsync().catch(() => {}); }
    try {
      const resolvedUrl = getMediaServingUrl(url);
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

  startPreviewRef.current = startPreviewFromPosition;

  async function handleClipPreview() {
    if (isPreviewing) { await stopClipPreview(); return; }
    await startPreviewFromPosition(startMsRef.current);
  }

  const bars = useMemo(() => seedBars(url), [url]);

  const startHandleX = useRef(0);
  const startPan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder:  () => true,
        onPanResponderGrant: () => {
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
          if (wasPreviewingRef.current) {
            wasPreviewingRef.current = false;
            startPreviewRef.current(startMsRef.current);
          }
        },
      }),
    [trackW, totalDurationMs]
  );

  const endHandleX = useRef(0);
  const endPan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder:  () => true,
        onPanResponderGrant: () => {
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
          if (wasPreviewingRef.current) {
            wasPreviewingRef.current = false;
            startPreviewRef.current(startMsRef.current);
          }
        },
      }),
    [trackW, totalDurationMs]
  );

  const startPct    = totalDurationMs > 0 ? startMs / totalDurationMs : 0;
  const endPct      = totalDurationMs > 0 ? endMs   / totalDurationMs : 1;
  const clipDuration = endMs - startMs;
  const clipOk      = clipDuration >= MIN_CLIP_MS && clipDuration <= MAX_CLIP_MS;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onCancel}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalSheet}>

          <View style={styles.sheetHandle} />

          <Text style={styles.trimTitle}>Trim Your Soundtrack</Text>
          <Text style={styles.trimSubtitle}>
            Drag the handles to choose a clip between 15 s and 2 min.
          </Text>

          <View style={styles.trimStats}>
            <View style={styles.trimStat}>
              <Text style={styles.trimStatLabel}>Start</Text>
              <Text style={styles.trimStatValue}>{fmtMs(startMs)}</Text>
            </View>
            <View style={styles.trimStatDivider} />
            <View style={styles.trimStat}>
              <Text style={styles.trimStatLabel}>Clip length</Text>
              <Text style={[styles.trimStatValue, { color: clipOk ? CORAL : "rgba(255,255,255,0.38)" }]}>
                {fmtMs(clipDuration)}
              </Text>
            </View>
            <View style={styles.trimStatDivider} />
            <View style={styles.trimStat}>
              <Text style={styles.trimStatLabel}>End</Text>
              <Text style={styles.trimStatValue}>{fmtMs(endMs)}</Text>
            </View>
          </View>

          <View
            style={styles.waveformContainer}
            onLayout={(e) => setTrackW(e.nativeEvent.layout.width - 32)}
          >
            <View style={styles.waveformInner}>
              {bars.map((h, i) => {
                const pct   = i / WAVEFORM_BARS;
                const inClip = pct >= startPct && pct <= endPct;
                return (
                  <View
                    key={i}
                    style={[
                      styles.waveBar,
                      {
                        height: `${Math.round(h * 100)}%`,
                        backgroundColor: inClip ? CORAL : "rgba(255,255,255,0.1)",
                        opacity: inClip ? 0.9 : 0.4,
                      },
                    ]}
                  />
                );
              })}

              <View
                style={[
                  styles.clipRegion,
                  {
                    left:  `${startPct * 100}%`,
                    right: `${(1 - endPct) * 100}%`,
                    backgroundColor: "rgba(232,72,85,0.08)",
                    borderColor:     "rgba(232,72,85,0.3)",
                  },
                ]}
                pointerEvents="none"
              />

              <View
                style={[styles.handle, styles.handleLeft, { left: `${startPct * 100}%` }]}
                {...startPan.panHandlers}
              >
                <View style={[styles.handleBar, { backgroundColor: CORAL }]} />
                <View style={[styles.handleKnob, { backgroundColor: CORAL }]}>
                  <Feather name="chevrons-right" size={8} color="#fff" />
                </View>
              </View>

              <View
                style={[styles.handle, styles.handleRight, { left: `${endPct * 100}%` }]}
                {...endPan.panHandlers}
              >
                <View style={[styles.handleBar, { backgroundColor: CORAL }]} />
                <View style={[styles.handleKnob, { backgroundColor: CORAL }]}>
                  <Feather name="chevrons-left" size={8} color="#fff" />
                </View>
              </View>
            </View>

            <View style={styles.timelineLabels}>
              <Text style={styles.timelineLabel}>0:00</Text>
              <Text style={styles.timelineLabel}>{fmtMs(totalDurationMs)}</Text>
            </View>
          </View>

          {!clipOk && (
            <Text style={styles.trimHint}>
              {clipDuration < MIN_CLIP_MS
                ? `Clip too short — minimum ${fmtMs(MIN_CLIP_MS)}`
                : `Clip too long — maximum ${fmtMs(MAX_CLIP_MS)}`}
            </Text>
          )}

          <TouchableOpacity
            style={[styles.trimPreviewBtn, !clipOk && { opacity: 0.5 }]}
            onPress={handleClipPreview}
            disabled={!clipOk}
            activeOpacity={0.8}
          >
            <Feather name={isPreviewing ? "pause" : "play"} size={15} color={CORAL} />
            <Text style={styles.trimPreviewText}>
              {isPreviewing ? "Pause preview" : "Preview clip"}
            </Text>
          </TouchableOpacity>

          <View style={styles.trimActions}>
            <TouchableOpacity style={styles.trimCancelBtn} onPress={onCancel}>
              <Text style={styles.trimCancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.trimConfirmBtn, { backgroundColor: clipOk ? CORAL : "rgba(255,255,255,0.1)" }]}
              onPress={() => clipOk && onConfirm(startMs, endMs)}
              disabled={!clipOk}
              activeOpacity={0.85}
            >
              <Text style={[styles.trimConfirmText, { color: clipOk ? "#fff" : "rgba(255,255,255,0.38)" }]}>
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
  root: {
    width: "100%",
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.08)",
    backgroundColor: "rgba(255,255,255,0.03)",
    paddingVertical: 14,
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
  headerTitle: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.7)",
  },
  optionalTag: {
    fontSize: 10,
    fontFamily: "Inter_500Medium",
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    color: "rgba(255,255,255,0.3)",
    backgroundColor: "rgba(255,255,255,0.06)",
  },

  selectionBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(232,72,85,0.25)",
    backgroundColor: "rgba(232,72,85,0.08)",
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  selectionLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: 7 },
  selectionLabel: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: CORAL,
  },
  selectionRight: { flexDirection: "row", alignItems: "center" },
  clipBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 2,
    backgroundColor: "rgba(232,72,85,0.15)",
  },
  clipBadgeText: {
    fontSize: 9,
    fontFamily: "Inter_600SemiBold",
    color: CORAL,
  },

  customRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
  },
  customName: {
    flex: 1,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.5)",
  },
  replaceText: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    color: CORAL,
  },

  uploadBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(232,72,85,0.2)",
    backgroundColor: "rgba(232,72,85,0.06)",
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  uploadText: {
    fontSize: 13.5,
    fontFamily: "Inter_500Medium",
    color: CORAL,
  },
  uploadSub: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    marginTop: 1,
    color: "rgba(255,255,255,0.3)",
  },

  // ── Trimmer modal ──────────────────────────────────────────────────────────
  modalOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  modalSheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === "ios" ? 36 : 24,
    gap: 14,
    backgroundColor: "#0A0205",
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignSelf: "center",
    marginBottom: 4,
  },
  trimTitle: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: "rgba(255,255,255,0.9)",
  },
  trimSubtitle: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    lineHeight: 18,
    marginTop: -4,
    color: "rgba(255,255,255,0.38)",
  },

  trimStats: {
    flexDirection: "row",
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.1)",
    backgroundColor: "rgba(255,255,255,0.05)",
    overflow: "hidden",
  },
  trimStat: { flex: 1, alignItems: "center", paddingVertical: 10, gap: 2 },
  trimStatLabel: {
    fontSize: 10,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.38)",
  },
  trimStatValue: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
    color: "rgba(255,255,255,0.9)",
  },
  trimStatDivider: {
    width: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(255,255,255,0.1)",
  },

  waveformContainer: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.1)",
    backgroundColor: "rgba(255,255,255,0.05)",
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
    shadowOpacity: 0.3,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  timelineLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 6,
  },
  timelineLabel: {
    fontSize: 10,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.38)",
  },

  trimHint: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    color: CORAL,
  },

  trimPreviewBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    backgroundColor: "rgba(255,255,255,0.05)",
    paddingVertical: 11,
  },
  trimPreviewText: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.9)",
  },

  trimActions: { flexDirection: "row", gap: 10 },
  trimCancelBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.1)",
    paddingVertical: 13,
  },
  trimCancelText: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.4)",
  },
  trimConfirmBtn: {
    flex: 2,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    paddingVertical: 13,
  },
  trimConfirmText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
});
