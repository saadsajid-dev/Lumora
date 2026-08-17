import { Feather } from "@expo/vector-icons";
import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import DraggableFlatList, {
  NestableDraggableFlatList,
  type RenderItemParams,
} from "react-native-draggable-flatlist";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { getMediaServingUrl, uploadMedia } from "@/utils/uploadMedia";

const CORAL  = "#E84855";
const GOLD   = "#FF9F1C";
const VIOLET = "rgba(150,100,200,0.85)";

export type StoryBlockType = "text" | "image" | "audio" | "video";

export interface StoryBlockInput {
  id: string;
  type: StoryBlockType;
  text?: string;
  url?: string;
}

interface Props {
  blocks: StoryBlockInput[];
  onAdd:     (block: StoryBlockInput) => void;
  onUpdate:  (id: string, changes: Partial<StoryBlockInput>) => void;
  onRemove:  (id: string) => void;
  onReorder: (blocks: StoryBlockInput[]) => void;
}

function generateId(): string {
  return `block_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// Generates a pseudo-random waveform from a seed string
function audioWaveBars(seed: string): number[] {
  let h = 5381;
  for (let i = 0; i < seed.length; i++) h = ((h << 5) + h) ^ seed.charCodeAt(i);
  return Array.from({ length: 28 }, (_, i) => {
    const v = Math.sin(h * 0.001 + i * 0.618033) * 0.5 + 0.5;
    return Math.max(0.08, Math.min(1, v));
  });
}

// Slight rotations for the scrapbook effect (text blocks excluded)
const CARD_ROTATIONS = [-1.1, 0.7, -0.4, 1.0, -0.6, 0.8];

// How far left a fragment must be dragged before it's deleted.
// Deliberately a large distance (near a full swipe) so it's easy to
// cancel by releasing early — matches "hasn't totally dragged to the
// end of screen" from the design spec.
const DELETE_THRESHOLD = -230;

/** Small 6-dot grip icon — the dedicated drag handle for reordering. */
function DragHandle() {
  return (
    <View style={styles.dragHandle}>
      {[0, 1, 2].map((row) => (
        <View key={row} style={styles.dragHandleRow}>
          <View style={styles.dragDot} />
          <View style={styles.dragDot} />
        </View>
      ))}
    </View>
  );
}

/**
 * Wraps a fragment card with a horizontal swipe-to-delete gesture.
 * Swiping left reveals a delete backdrop; releasing before the
 * threshold springs back (cancel), releasing past it commits the
 * delete with a fade+slide-out.
 */
function SwipeToDelete({
  children,
  onDelete,
}: {
  children: React.ReactNode;
  onDelete: () => void;
}) {
  const translateX = useSharedValue(0);
  const opacity = useSharedValue(1);

  const pan = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-14, 14])
    .onUpdate((e) => {
      translateX.value = Math.min(0, e.translationX);
    })
    .onEnd(() => {
      if (translateX.value < DELETE_THRESHOLD) {
        translateX.value = withTiming(-420, { duration: 220 });
        opacity.value = withTiming(0, { duration: 220 }, (finished) => {
          if (finished) runOnJS(onDelete)();
        });
      } else {
        translateX.value = withSpring(0, { damping: 18, stiffness: 220 });
      }
    });

  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
    opacity: opacity.value,
  }));

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: translateX.value < -16 ? Math.min(1, -translateX.value / 120) : 0,
  }));

  return (
    <View style={styles.swipeWrap}>
      <Animated.View style={[styles.deleteBackdrop, backdropStyle]}>
        <Feather name="trash-2" size={18} color="#fff" />
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View style={cardStyle}>{children}</Animated.View>
      </GestureDetector>
    </View>
  );
}

export default function StoryBlockEditor({ blocks, onAdd, onUpdate, onRemove, onReorder }: Props) {
  const [uploadingCount, setUploadingCount] = useState(0);
  const [uploadError,    setUploadError]    = useState<string | null>(null);
  const recordingRef = useRef<Audio.Recording | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recSeconds,  setRecSeconds]  = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordStartRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      timerRef.current && clearInterval(timerRef.current);
      recordingRef.current?.stopAndUnloadAsync().catch(() => {});
    };
  }, []);

  async function addMedia(uri: string, mimeType: string, type: StoryBlockType) {
    setUploadingCount((n) => n + 1);
    setUploadError(null);
    try {
      const objectPath = await uploadMedia(uri, mimeType);
      onAdd({ id: generateId(), type, url: objectPath });
    } catch {
      setUploadError("Upload failed — please try again.");
    } finally {
      setUploadingCount((n) => n - 1);
    }
  }

  function handleAddText() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onAdd({ id: generateId(), type: "text", text: "" });
  }

  async function handleAddPhoto() {
    Alert.alert("Leave a photo", "Choose a source", [
      {
        text: "Camera",
        onPress: async () => {
          const { status } = await ImagePicker.requestCameraPermissionsAsync();
          if (status !== "granted") {
            Alert.alert("Permission needed", "Allow camera access to take a photo.");
            return;
          }
          const result = await ImagePicker.launchCameraAsync({
            mediaTypes: "images",
            allowsEditing: true,
            quality: 0.82,
          });
          if (!result.canceled && result.assets[0]) {
            const a = result.assets[0];
            await addMedia(a.uri, a.mimeType ?? "image/jpeg", "image");
          }
        },
      },
      {
        text: "Photo Library",
        onPress: async () => {
          const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (status !== "granted") {
            Alert.alert("Permission needed", "Allow photo library access.");
            return;
          }
          const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: "images",
            allowsEditing: true,
            quality: 0.82,
          });
          if (!result.canceled && result.assets[0]) {
            const a = result.assets[0];
            await addMedia(a.uri, a.mimeType ?? "image/jpeg", "image");
          }
        },
      },
      { text: "Cancel", style: "cancel" },
    ]);
  }

  async function handleAddVideo() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission needed", "Allow photo library access for video.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: "videos",
      allowsEditing: false,
      videoMaxDuration: 120,
    });
    if (!result.canceled && result.assets[0]) {
      const a = result.assets[0];
      await addMedia(a.uri, a.mimeType ?? "video/mp4", "video");
    }
  }

  async function startRecording() {
    if (Platform.OS === "web") {
      Alert.alert("Not supported", "Audio recording is not supported on web.");
      return;
    }
    const { status } = await Audio.requestPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission needed", "Allow microphone access to record audio.");
      return;
    }
    try {
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const rec = new Audio.Recording();
      await rec.prepareToRecordAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      await rec.startAsync();
      recordingRef.current = rec;
      recordStartRef.current = Date.now();
      setIsRecording(true);
      setRecSeconds(0);
      timerRef.current = setInterval(() => setRecSeconds((s) => s + 1), 1000);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {
      Alert.alert("Error", "Could not start recording. Please try again.");
    }
  }

  async function stopRecording() {
    timerRef.current && clearInterval(timerRef.current);
    setIsRecording(false);
    const rec = recordingRef.current;
    recordingRef.current = null;
    if (!rec) return;
    try {
      await rec.stopAndUnloadAsync();
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
      const elapsed = Date.now() - recordStartRef.current;
      // Discard recordings shorter than 1 second
      if (elapsed < 1000) return;
      const uri = rec.getURI();
      if (uri) await addMedia(uri, "audio/mp4", "audio");
    } catch {
      setUploadError("Audio upload failed — please try again.");
    }
  }

  

  return (
    <View style={styles.container}>
      {/* Existing fragments */}
      {blocks.length > 0 && (
        <View style={styles.fragmentList}>
          <NestableDraggableFlatList
            data={blocks}
            style={styles.fullBleedList}
            keyExtractor={(block) => block.id}
            onDragEnd={({ data }) => onReorder(data)}
            ItemSeparatorComponent={() => <View style={styles.fragmentSeparator} />}
            renderItem={({ item: block, drag, isActive, getIndex }: RenderItemParams<StoryBlockInput>) => {
              const index = getIndex() ?? 0;
              const rotation = block.type !== "text"
                ? CARD_ROTATIONS[index % CARD_ROTATIONS.length]
                : 0;
              return (
                <SwipeToDelete onDelete={() => onRemove(block.id)}>
                  <View style={styles.fragmentInset}>
                  <View
                    style={[
                      styles.fragmentCard,
                      block.type === "text" && styles.fragmentCardText,
                      block.type === "image" && styles.fragmentCardImage,
                      block.type === "audio" && styles.fragmentCardAudio,
                      block.type === "video" && styles.fragmentCardVideo,
                      { transform: [{ rotate: `${rotation}deg` }] },
                      isActive && styles.fragmentCardDragging,
                    ]}
                  >
                    {/* Dedicated drag handle — the only place that starts a reorder drag */}
                    <Pressable
                      onPressIn={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                        drag();
                      }}
                      hitSlop={10}
                      style={styles.dragHandleTouchTarget}
                    >
                      <DragHandle />
                    </Pressable>

                    {block.type === "text" && (
                      <TextInput
                        style={styles.journalInput}
                        placeholder="Write your thought here…"
                        placeholderTextColor="rgba(255,248,235,0.22)"
                        value={block.text ?? ""}
                        onChangeText={(v) => onUpdate(block.id, { text: v })}
                        multiline
                        numberOfLines={4}
                        textAlignVertical="top"
                        maxLength={1000}
                      />
                    )}

                    {block.type === "image" && (
                      block.url ? (
                        <Image
                          source={{ uri: getMediaServingUrl(block.url) }}
                          style={styles.photoPreview}
                          resizeMode="cover"
                        />
                      ) : (
                        <View style={styles.photoPlaceholder}>
                          <Feather name="image" size={28} color={CORAL} />
                          <Text style={styles.photoPlaceholderText}>Developing…</Text>
                        </View>
                      )
                    )}

                    {block.type === "audio" && (
                      <View style={styles.audioFragment}>
                        <View style={styles.audioGlow} />
                        <View style={styles.audioWave}>
                          {audioWaveBars(block.url || block.id).map((v, j) => (
                            <View
                              key={j}
                              style={[
                                styles.audioBar,
                                {
                                  height: Math.max(4, v * 42),
                                  backgroundColor: `rgba(255,159,28,${0.25 + v * 0.65})`,
                                },
                              ]}
                            />
                          ))}
                        </View>
                        <Text style={styles.audioLabel}>Voice recording</Text>
                      </View>
                    )}

                    {block.type === "video" && (
                      <View style={styles.videoFragment}>
                        <View style={styles.filmPerfs}>
                          {Array.from({ length: 6 }).map((_, j) => (
                            <View key={j} style={styles.filmPerf} />
                          ))}
                        </View>
                        <View style={styles.videoCenter}>
                          <Feather name="play-circle" size={36} color="rgba(150,100,200,0.7)" />
                          <Text style={styles.videoLabel}>Video clip</Text>
                        </View>
                        <View style={styles.filmPerfs}>
                          {Array.from({ length: 6 }).map((_, j) => (
                            <View key={j} style={styles.filmPerf} />
                          ))}
                        </View>
                      </View>
                    )}
                  </View>
                  </View>
                </SwipeToDelete>
              );
            }}
          />
        </View>
      )}

      {uploadingCount > 0 && (
        <View style={styles.uploadingRow}>
          <ActivityIndicator size="small" color={CORAL} />
          <Text style={styles.uploadingText}>
            Preserving{uploadingCount > 1 ? ` ${uploadingCount} fragments` : " fragment"}…
          </Text>
        </View>
      )}

      {uploadError && <Text style={styles.errorText}>{uploadError}</Text>}

      {/* Organic action buttons */}
      <View style={styles.actions}>
        {/* Row 1: Leave a thought — full width, most prominent */}
        <TouchableOpacity style={styles.thoughtAction} onPress={handleAddText} activeOpacity={0.8}>
          <Feather name="feather" size={17} color="rgba(255,255,255,0.5)" />
          <View style={{ flex: 1 }}>
            <Text style={styles.thoughtActionTitle}>Leave a thought</Text>
            <Text style={styles.thoughtActionHint}>words, feelings, a memory</Text>
          </View>
          <Feather name="plus" size={14} color="rgba(255,255,255,0.25)" />
        </TouchableOpacity>

        {/* Row 2: Photo + Voice — side by side */}
        <View style={styles.actionRow}>
          <TouchableOpacity
            style={[styles.squareAction, styles.photoAction]}
            onPress={handleAddPhoto}
            disabled={uploadingCount > 0}
            activeOpacity={0.8}
          >
            <Feather name="camera" size={22} color={CORAL} />
            <Text style={[styles.squareActionTitle, { color: CORAL }]}>Leave a photo</Text>
          </TouchableOpacity>

          {/* Voice — hold to record */}
          <Pressable
            style={[
              styles.squareAction,
              styles.voiceAction,
              isRecording && styles.voiceActionRecording,
            ]}
            onPressIn={() => { startRecording(); }}
            onPressOut={() => { stopRecording(); }}
            disabled={uploadingCount > 0}
          >
            <Feather
              name={isRecording ? "mic" : "mic"}
              size={22}
              color={isRecording ? "#fff" : GOLD}
            />
            <Text style={[styles.squareActionTitle, { color: isRecording ? "#fff" : GOLD }]}>
              {isRecording
                ? `${Math.floor(recSeconds / 60)}:${String(recSeconds % 60).padStart(2, "0")}`
                : "Hold for voice"}
            </Text>
            {isRecording && (
              <View style={styles.recDot} />
            )}
          </Pressable>
        </View>

        {/* Row 3: Video — less prominent */}
        <TouchableOpacity
          style={[styles.videoAction]}
          onPress={handleAddVideo}
          disabled={uploadingCount > 0}
          activeOpacity={0.8}
        >
          <Feather name="film" size={15} color="rgba(150,100,200,0.75)" />
          <Text style={styles.videoActionText}>Leave a scene</Text>
        </TouchableOpacity>
      </View>

      {/* Empty state */}
      {blocks.length === 0 && !isRecording && uploadingCount === 0 && (
        <Text style={styles.emptyHint}>
          Drag the handle to reorder · swipe left to remove.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },

  fragmentList: { gap: 12 },

  // Fragment cards
  fragmentCard: {
    borderRadius: 13,
    overflow: "hidden",
    position: "relative",
  },
  fragmentCardText: {
    backgroundColor: "rgba(255,248,235,0.04)",
    borderWidth: 1,
    borderColor: "rgba(255,200,100,0.14)",
  },
  fragmentCardImage: {
    backgroundColor: "rgba(232,72,85,0.06)",
    borderWidth: 1,
    borderColor: "rgba(232,72,85,0.15)",
  },
  fragmentCardAudio: {
    backgroundColor: "rgba(255,159,28,0.06)",
    borderWidth: 1,
    borderColor: "rgba(255,159,28,0.18)",
  },
  fragmentCardVideo: {
    backgroundColor: "rgba(100,60,160,0.1)",
    borderWidth: 1,
    borderColor: "rgba(150,100,200,0.2)",
  },

  // Long-press hint
  fragmentHintDot: {
    position: "absolute",
    top: 9,
    right: 9,
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.15)",
    zIndex: 2,
  },

  // Swipe-to-delete wrapper
  swipeWrap: {
    position: "relative",
  },
  deleteBackdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: CORAL,
    alignItems: "flex-end",
    justifyContent: "center",
    paddingRight: 32,
  },

  // Full-bleed breakout: cancels the parent screen's 24px horizontal
  // padding so the swipe gesture, delete backdrop, and drag-lift all
  // have room to move within the true device edges instead of being
  // clipped by the padded content column.
  fullBleedList: {
    marginHorizontal: -24,
  },
  fragmentInset: {
    paddingHorizontal: 24,
  },
  fragmentSeparator: {
    height: 12,
  },
  // Dragging state
  fragmentCardDragging: {
    opacity: 0.92,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 8,
    transform: [{ scale: 1.02 }],
  },

  // Dedicated drag handle — right side, vertically centered
  dragHandleTouchTarget: {
    position: "absolute",
    top: 0,
    bottom: 0,
    right: 4,
    width: 34,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 3,
  },
  dragHandle: {
    gap: 3.5,
    padding: 6,
  },
  dragHandleRow: {
    flexDirection: "row",
    gap: 3.5,
  },
  dragDot: {
    width: 3.5,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.32)",
  },

  // Text / journal
  journalInput: {
    fontFamily: "Caveat_400Regular",
    fontSize: 20,
    color: "rgba(255,248,235,0.9)",
    lineHeight: 29,
    letterSpacing: 0.3,
    padding: 14,
    paddingRight: 40,
    minHeight: 90,
    textAlignVertical: "top",
  },

  // Photo
  photoPreview: {
    width: "100%",
    height: 200,
    borderRadius: 12,
  },
  photoPlaceholder: {
    height: 120,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  photoPlaceholderText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: "rgba(232,72,85,0.6)",
    fontStyle: "italic",
  },

  // Audio
  audioFragment: {
    padding: 16,
    alignItems: "center",
    position: "relative",
  },
  audioGlow: {
    position: "absolute",
    top: "50%",
    alignSelf: "center",
    width: 160,
    height: 80,
    borderRadius: 80,
    backgroundColor: "rgba(255,159,28,0.08)",
    transform: [{ translateY: -40 }],
  },
  audioWave: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    height: 48,
    marginBottom: 8,
  },
  audioBar: {
    width: 3,
    borderRadius: 2,
    backgroundColor: "rgba(255,159,28,0.6)",
  },
  audioLabel: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,159,28,0.65)",
    fontStyle: "italic",
  },

  // Video
  videoFragment: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    gap: 14,
  },
  filmPerfs: { gap: 4 },
  filmPerf: {
    width: 8,
    height: 10,
    borderRadius: 2,
    backgroundColor: "rgba(150,100,200,0.25)",
  },
  videoCenter: { flex: 1, alignItems: "center", gap: 7 },
  videoLabel: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: "rgba(150,100,200,0.65)",
    fontStyle: "italic",
  },

  // Uploading + error
  uploadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: "rgba(232,72,85,0.07)",
  },
  uploadingText: { fontSize: 13, fontFamily: "Inter_500Medium", color: CORAL },
  errorText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: "rgba(232,72,85,0.8)",
    paddingHorizontal: 2,
  },

  // Action buttons
  actions: { gap: 8 },

  // "Leave a thought" — full width, prominent
  thoughtAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 15,
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.09)",
  },
  thoughtActionTitle: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.7)",
  },
  thoughtActionHint: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.28)",
    marginTop: 1,
  },

  // Photo + Voice row
  actionRow: { flexDirection: "row", gap: 8 },

  squareAction: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderRadius: 14,
    paddingVertical: 20,
    borderWidth: 1,
  },
  squareActionTitle: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    textAlign: "center",
  },
  photoAction: {
    backgroundColor: "rgba(232,72,85,0.07)",
    borderColor: "rgba(232,72,85,0.2)",
  },
  voiceAction: {
    backgroundColor: "rgba(255,159,28,0.07)",
    borderColor: "rgba(255,159,28,0.2)",
  },
  voiceActionRecording: {
    backgroundColor: GOLD,
    borderColor: GOLD,
  },
  recDot: {
    position: "absolute",
    top: 10,
    right: 12,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#fff",
  },

  // "Leave a scene" — less prominent
  videoAction: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 12,
    paddingVertical: 12,
    backgroundColor: "rgba(100,60,160,0.07)",
    borderWidth: 1,
    borderColor: "rgba(150,100,200,0.18)",
  },
  videoActionText: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: "rgba(150,100,200,0.75)",
  },

  emptyHint: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.2)",
    textAlign: "center",
    paddingVertical: 4,
    fontStyle: "italic",
  },
});
