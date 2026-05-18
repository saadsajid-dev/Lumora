import { Feather } from "@expo/vector-icons";
import { Audio } from "expo-av";
import * as ImagePicker from "expo-image-picker";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { uploadMedia } from "@/utils/uploadMedia";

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
  onAdd:    (block: StoryBlockInput) => void;
  onUpdate: (id: string, changes: Partial<StoryBlockInput>) => void;
  onRemove: (id: string) => void;
  onMove:   (id: string, direction: "up" | "down") => void;
}

function generateId(): string {
  return `block_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

const TYPE_ICON: Record<StoryBlockType, React.ComponentProps<typeof Feather>["name"]> = {
  text:  "type",
  image: "image",
  audio: "mic",
  video: "film",
};

const TYPE_LABEL: Record<StoryBlockType, string> = {
  text:  "Text",
  image: "Photo",
  audio: "Voice",
  video: "Video",
};

const TYPE_COLOR: Record<StoryBlockType, string> = {
  text:  "rgba(255,255,255,0.6)",
  image: CORAL,
  audio: GOLD,
  video: VIOLET,
};

const TYPE_TINT: Record<StoryBlockType, string> = {
  text:  "rgba(255,255,255,0.06)",
  image: "rgba(232,72,85,0.12)",
  audio: "rgba(255,159,28,0.12)",
  video: "rgba(150,100,200,0.12)",
};

export default function StoryBlockEditor({ blocks, onAdd, onUpdate, onRemove, onMove }: Props) {
  const [uploadingCount, setUploadingCount] = useState(0);
  const [uploadError,    setUploadError]    = useState<string | null>(null);
  const recordingRef = useRef<Audio.Recording | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recSeconds,  setRecSeconds]  = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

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
    onAdd({ id: generateId(), type: "text", text: "" });
  }

  async function handleAddPhoto() {
    Alert.alert("Add Photo", "Choose a source", [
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

  async function handleStartRecording() {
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
      setIsRecording(true);
      setRecSeconds(0);
      timerRef.current = setInterval(() => setRecSeconds((s) => s + 1), 1000);
    } catch {
      Alert.alert("Error", "Could not start recording. Please try again.");
    }
  }

  async function handleStopRecording() {
    timerRef.current && clearInterval(timerRef.current);
    setIsRecording(false);
    const rec = recordingRef.current;
    recordingRef.current = null;
    if (!rec) return;
    try {
      await rec.stopAndUnloadAsync();
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
      const uri = rec.getURI();
      if (uri) await addMedia(uri, "audio/mp4", "audio");
    } catch {
      setUploadError("Audio upload failed — please try again.");
    }
  }

  return (
    <View style={styles.container}>
      {blocks.length === 0 ? (
        <View style={styles.emptyHint}>
          <Feather name="layers" size={15} color="rgba(255,255,255,0.25)" />
          <Text style={styles.emptyText}>Add text, photos, voice, or video below</Text>
        </View>
      ) : (
        <View style={styles.blockList}>
          {blocks.map((block, index) => (
            <View key={block.id} style={styles.blockCard}>
              <View style={styles.blockTypeRow}>
                <View style={[styles.blockTypePill, { backgroundColor: TYPE_TINT[block.type] }]}>
                  <Feather name={TYPE_ICON[block.type]} size={11} color={TYPE_COLOR[block.type]} />
                  <Text style={[styles.blockTypeLabel, { color: TYPE_COLOR[block.type] }]}>
                    {TYPE_LABEL[block.type]}
                  </Text>
                </View>
                <View style={styles.blockControls}>
                  <TouchableOpacity
                    onPress={() => onMove(block.id, "up")}
                    disabled={index === 0}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Feather
                      name="chevron-up"
                      size={18}
                      color={index === 0 ? "rgba(255,255,255,0.1)" : "rgba(255,255,255,0.35)"}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => onMove(block.id, "down")}
                    disabled={index === blocks.length - 1}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Feather
                      name="chevron-down"
                      size={18}
                      color={
                        index === blocks.length - 1
                          ? "rgba(255,255,255,0.1)"
                          : "rgba(255,255,255,0.35)"
                      }
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => onRemove(block.id)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Feather name="trash-2" size={15} color="rgba(232,72,85,0.55)" />
                  </TouchableOpacity>
                </View>
              </View>

              {block.type === "text" ? (
                <TextInput
                  style={styles.textBlockInput}
                  placeholder="Write something here…"
                  placeholderTextColor="rgba(255,255,255,0.2)"
                  value={block.text ?? ""}
                  onChangeText={(v) => onUpdate(block.id, { text: v })}
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                  maxLength={1000}
                />
              ) : (
                <View style={styles.mediaPreview}>
                  <Feather name={TYPE_ICON[block.type]} size={14} color={TYPE_COLOR[block.type]} />
                  <Text style={styles.mediaPreviewLabel}>{TYPE_LABEL[block.type]} ready</Text>
                  <Feather name="check-circle" size={12} color="rgba(52,199,89,0.7)" />
                </View>
              )}
            </View>
          ))}
        </View>
      )}

      {uploadingCount > 0 && (
        <View style={styles.uploadingRow}>
          <ActivityIndicator size="small" color={CORAL} />
          <Text style={styles.uploadingText}>
            Uploading{uploadingCount > 1 ? ` ${uploadingCount} files` : ""}…
          </Text>
        </View>
      )}

      {uploadError && <Text style={styles.errorText}>{uploadError}</Text>}

      {isRecording ? (
        <TouchableOpacity style={styles.recordingStopBtn} onPress={handleStopRecording}>
          <Feather name="square" size={15} color="#fff" />
          <Text style={styles.recordingStopText}>
            Stop — {Math.floor(recSeconds / 60)}:{String(recSeconds % 60).padStart(2, "0")}
          </Text>
        </TouchableOpacity>
      ) : (
        <View style={styles.addButtons}>
          <TouchableOpacity style={[styles.addBtn, styles.addBtnText]} onPress={handleAddText}>
            <Feather name="type" size={14} color="rgba(255,255,255,0.5)" />
            <Text style={[styles.addBtnLabel, { color: "rgba(255,255,255,0.5)" }]}>Text</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.addBtn, styles.addBtnPhoto]}
            onPress={handleAddPhoto}
            disabled={uploadingCount > 0}
          >
            <Feather name="image" size={14} color={CORAL} />
            <Text style={[styles.addBtnLabel, { color: CORAL }]}>Photo</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.addBtn, styles.addBtnVoice]}
            onPress={handleStartRecording}
            disabled={uploadingCount > 0}
          >
            <Feather name="mic" size={14} color={GOLD} />
            <Text style={[styles.addBtnLabel, { color: GOLD }]}>Voice</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.addBtn, styles.addBtnVideo]}
            onPress={handleAddVideo}
            disabled={uploadingCount > 0}
          >
            <Feather name="film" size={14} color="rgba(150,100,200,0.9)" />
            <Text style={[styles.addBtnLabel, { color: "rgba(150,100,200,0.9)" }]}>Video</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 10 },

  emptyHint: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 13,
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: 10,
    borderColor: "rgba(255,255,255,0.1)",
  },
  emptyText: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    lineHeight: 18,
    color: "rgba(255,255,255,0.32)",
  },

  blockList: { gap: 8 },
  blockCard: {
    borderRadius: 11,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    backgroundColor: "rgba(255,255,255,0.03)",
    padding: 10,
    gap: 8,
  },
  blockTypeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  blockTypePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 20,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  blockTypeLabel: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  blockControls:  { flexDirection: "row", alignItems: "center", gap: 12 },

  textBlockInput: {
    borderWidth: 1,
    borderRadius: 8,
    borderColor: "rgba(255,255,255,0.08)",
    backgroundColor: "rgba(255,255,255,0.04)",
    padding: 10,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.88)",
    minHeight: 64,
    lineHeight: 20,
  },

  mediaPreview: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 9,
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  mediaPreviewLabel: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.45)",
  },

  uploadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: "rgba(232,72,85,0.08)",
  },
  uploadingText: { fontSize: 13, fontFamily: "Inter_500Medium", color: CORAL },
  errorText:     { fontSize: 13, fontFamily: "Inter_400Regular", color: "rgba(232,72,85,0.8)" },

  recordingStopBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 12,
    paddingVertical: 13,
    backgroundColor: CORAL,
  },
  recordingStopText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: "#fff" },

  addButtons: { flexDirection: "row", gap: 7 },
  addBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    borderRadius: 11,
    paddingVertical: 11,
    borderWidth: 1,
  },
  addBtnText: {
    backgroundColor: "rgba(255,255,255,0.04)",
    borderColor: "rgba(255,255,255,0.1)",
  },
  addBtnPhoto: {
    backgroundColor: "rgba(232,72,85,0.08)",
    borderColor: "rgba(232,72,85,0.2)",
  },
  addBtnVoice: {
    backgroundColor: "rgba(255,159,28,0.08)",
    borderColor: "rgba(255,159,28,0.2)",
  },
  addBtnVideo: {
    backgroundColor: "rgba(150,100,200,0.08)",
    borderColor: "rgba(150,100,200,0.2)",
  },
  addBtnLabel: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
});
