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

import { useColors } from "@/hooks/useColors";
import { uploadMedia } from "@/utils/uploadMedia";

export type StoryBlockType = "text" | "image" | "audio" | "video";

export interface StoryBlockInput {
  id: string;
  type: StoryBlockType;
  text?: string;
  url?: string;
}

interface Props {
  blocks: StoryBlockInput[];
  onAdd: (block: StoryBlockInput) => void;
  onUpdate: (id: string, changes: Partial<StoryBlockInput>) => void;
  onRemove: (id: string) => void;
  onMove: (id: string, direction: "up" | "down") => void;
}

function generateId(): string {
  return `block_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

const TYPE_ICON: Record<StoryBlockType, React.ComponentProps<typeof Feather>["name"]> = {
  text: "type",
  image: "image",
  audio: "mic",
  video: "film",
};
const TYPE_LABEL: Record<StoryBlockType, string> = {
  text: "Text",
  image: "Photo",
  audio: "Voice",
  video: "Video",
};

export default function StoryBlockEditor({ blocks, onAdd, onUpdate, onRemove, onMove }: Props) {
  const colors = useColors();
  const [uploadingCount, setUploadingCount] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const recordingRef = useRef<Audio.Recording | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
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
        <View style={[styles.emptyHint, { borderColor: colors.border }]}>
          <Feather name="layers" size={18} color={colors.mutedForeground} />
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            Build your story — add text, photos, voice memos, or video below
          </Text>
        </View>
      ) : (
        <View style={styles.blockList}>
          {blocks.map((block, index) => (
            <View
              key={block.id}
              style={[styles.blockCard, { backgroundColor: colors.background, borderColor: colors.border }]}
            >
              <View style={styles.blockTypeRow}>
                <View style={[styles.blockTypePill, { backgroundColor: colors.secondary }]}>
                  <Feather name={TYPE_ICON[block.type]} size={11} color={colors.primary} />
                  <Text style={[styles.blockTypeLabel, { color: colors.primary }]}>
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
                      color={index === 0 ? colors.border : colors.mutedForeground}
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
                      color={index === blocks.length - 1 ? colors.border : colors.mutedForeground}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => onRemove(block.id)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Feather name="trash-2" size={16} color={colors.destructive} />
                  </TouchableOpacity>
                </View>
              </View>

              {block.type === "text" ? (
                <TextInput
                  style={[
                    styles.textBlockInput,
                    { color: colors.foreground, borderColor: colors.border },
                  ]}
                  placeholder="Write something here..."
                  placeholderTextColor={colors.mutedForeground}
                  value={block.text ?? ""}
                  onChangeText={(v) => onUpdate(block.id, { text: v })}
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                  maxLength={1000}
                />
              ) : (
                <View style={[styles.mediaPreview, { backgroundColor: colors.secondary }]}>
                  <Feather name={TYPE_ICON[block.type]} size={16} color={colors.primary} />
                  <Text style={[styles.mediaPreviewLabel, { color: colors.mutedForeground }]}>
                    {TYPE_LABEL[block.type]} ready to share
                  </Text>
                  <Feather name="check-circle" size={14} color={colors.success} />
                </View>
              )}
            </View>
          ))}
        </View>
      )}

      {uploadingCount > 0 && (
        <View style={[styles.uploadingRow, { backgroundColor: colors.secondary }]}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={[styles.uploadingText, { color: colors.primary }]}>
            Uploading{uploadingCount > 1 ? ` ${uploadingCount} files` : ""}...
          </Text>
        </View>
      )}

      {uploadError && (
        <Text style={[styles.errorText, { color: colors.destructive }]}>{uploadError}</Text>
      )}

      {isRecording ? (
        <TouchableOpacity
          style={[styles.recordingStopBtn, { backgroundColor: colors.destructive }]}
          onPress={handleStopRecording}
        >
          <Feather name="square" size={16} color="#fff" />
          <Text style={styles.recordingStopText}>
            Stop Recording — {Math.floor(recSeconds / 60)}:
            {String(recSeconds % 60).padStart(2, "0")}
          </Text>
        </TouchableOpacity>
      ) : (
        <View style={styles.addButtons}>
          <TouchableOpacity
            style={[styles.addBtn, { backgroundColor: colors.secondary }]}
            onPress={handleAddText}
          >
            <Feather name="type" size={15} color={colors.foreground} />
            <Text style={[styles.addBtnLabel, { color: colors.foreground }]}>Text</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.addBtn, { backgroundColor: "#FFF0EE" }]}
            onPress={handleAddPhoto}
            disabled={uploadingCount > 0}
          >
            <Feather name="image" size={15} color={colors.primary} />
            <Text style={[styles.addBtnLabel, { color: colors.primary }]}>Photo</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.addBtn, { backgroundColor: "#FFF8EC" }]}
            onPress={handleStartRecording}
            disabled={uploadingCount > 0}
          >
            <Feather name="mic" size={15} color={colors.accent} />
            <Text style={[styles.addBtnLabel, { color: colors.accent }]}>Voice</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.addBtn, { backgroundColor: "#EEF4FF" }]}
            onPress={handleAddVideo}
            disabled={uploadingCount > 0}
          >
            <Feather name="film" size={15} color="#4A7FFF" />
            <Text style={[styles.addBtnLabel, { color: "#4A7FFF" }]}>Video</Text>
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
    padding: 14,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderRadius: 12,
  },
  emptyText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    flex: 1,
    lineHeight: 18,
  },
  blockList: { gap: 8 },
  blockCard: {
    borderRadius: 12,
    borderWidth: 1,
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
  blockControls: { flexDirection: "row", alignItems: "center", gap: 12 },
  textBlockInput: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    minHeight: 68,
    lineHeight: 20,
  },
  mediaPreview: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  mediaPreviewLabel: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
  uploadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 10,
    borderRadius: 10,
  },
  uploadingText: { fontSize: 13, fontFamily: "Inter_500Medium" },
  errorText: { fontSize: 13, fontFamily: "Inter_400Regular" },
  recordingStopBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 12,
    paddingVertical: 14,
  },
  recordingStopText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },
  addButtons: { flexDirection: "row", gap: 8 },
  addBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    borderRadius: 12,
    paddingVertical: 12,
  },
  addBtnLabel: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
});
