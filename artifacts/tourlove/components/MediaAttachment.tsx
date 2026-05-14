import { Feather } from "@expo/vector-icons";
import { Audio } from "expo-av";
import * as ImagePicker from "expo-image-picker";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { useColors } from "@/hooks/useColors";
import { uploadMedia } from "@/utils/uploadMedia";

export type MediaType = "photo" | "audio" | "video";
export type AttachmentItem = { objectPath: string; mediaType: MediaType };

interface Props {
  attachments: AttachmentItem[];
  onAdd: (objectPath: string, mediaType: MediaType) => void;
  onRemove: (index: number) => void;
}

export default function MediaAttachment({ attachments, onAdd, onRemove }: Props) {
  const colors = useColors();

  const [isUploading, setIsUploading] = useState(false);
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

  async function addMedia(uri: string, mimeType: string, type: MediaType) {
    console.log(`[MediaAttachment] addMedia: type="${type}" uri="${uri}" mimeType="${mimeType}"`);
    setIsUploading(true);
    setUploadError(null);
    try {
      const objectPath = await uploadMedia(uri, mimeType);
      console.log(`[MediaAttachment] upload SUCCESS: objectPath="${objectPath}"`);
      onAdd(objectPath, type);
    } catch (err) {
      console.error("[MediaAttachment] upload FAILED:", String(err));
      setUploadError("Upload failed — please try again.");
    } finally {
      setIsUploading(false);
    }
  }

  async function handleAddPhoto() {
    Alert.alert("Add Photo", "Choose a source", [
      {
        text: "Camera",
        onPress: async () => {
          try {
            const { status } = await ImagePicker.requestCameraPermissionsAsync();
            console.log("[MediaAttachment] camera perm:", status);
            if (status !== "granted") {
              Alert.alert("Permission needed", "Allow camera access to take a photo.");
              return;
            }
            const result = await ImagePicker.launchCameraAsync({
              mediaTypes: "images",
              allowsEditing: true,
              quality: 0.82,
            });
            console.log("[MediaAttachment] camera canceled:", result.canceled);
            if (!result.canceled && result.assets[0]) {
              const a = result.assets[0];
              console.log("[MediaAttachment] camera asset uri:", a.uri, "mime:", a.mimeType);
              await addMedia(a.uri, a.mimeType ?? "image/jpeg", "photo");
            }
          } catch (err) {
            console.error("[MediaAttachment] camera onPress threw:", String(err));
          }
        },
      },
      {
        text: "Photo Library",
        onPress: async () => {
          try {
            const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
            console.log("[MediaAttachment] library perm:", status);
            if (status !== "granted") {
              Alert.alert("Permission needed", "Allow photo library access.");
              return;
            }
            const result = await ImagePicker.launchImageLibraryAsync({
              mediaTypes: "images",
              allowsEditing: true,
              quality: 0.82,
            });
            console.log("[MediaAttachment] library canceled:", result.canceled);
            if (!result.canceled && result.assets[0]) {
              const a = result.assets[0];
              console.log("[MediaAttachment] library asset uri:", a.uri, "mime:", a.mimeType);
              await addMedia(a.uri, a.mimeType ?? "image/jpeg", "photo");
            }
          } catch (err) {
            console.error("[MediaAttachment] library onPress threw:", String(err));
          }
        },
      },
      { text: "Cancel", style: "cancel" },
    ]);
  }

  async function handleAddVideo() {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      console.log("[MediaAttachment] video perm:", status);
      if (status !== "granted") {
        Alert.alert("Permission needed", "Allow photo library access to attach a video.");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: "videos",
        videoMaxDuration: 60,
      });
      console.log("[MediaAttachment] video canceled:", result.canceled);
      if (!result.canceled && result.assets[0]) {
        const a = result.assets[0];
        console.log("[MediaAttachment] video asset uri:", a.uri, "mime:", a.mimeType);
        await addMedia(a.uri, a.mimeType ?? "video/mp4", "video");
      }
    } catch (err) {
      console.error("[MediaAttachment] video picker threw:", String(err));
    }
  }

  async function handleStartRecording() {
    try {
      const { status } = await Audio.requestPermissionsAsync();
      console.log("[MediaAttachment] mic perm:", status);
      if (status !== "granted") {
        Alert.alert("Permission needed", "Allow microphone access to record audio.");
        return;
      }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );
      recordingRef.current = recording;
      setIsRecording(true);
      setRecSeconds(0);
      timerRef.current = setInterval(() => setRecSeconds((s) => s + 1), 1000);
      console.log("[MediaAttachment] recording started");
    } catch (err) {
      console.error("[MediaAttachment] startRecording threw:", String(err));
      Alert.alert("Error", "Could not start recording. Please try again.");
    }
  }

  async function handleStopRecording() {
    if (!recordingRef.current) return;
    timerRef.current && clearInterval(timerRef.current);
    setIsRecording(false);
    try {
      await recordingRef.current.stopAndUnloadAsync();
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false });
      const uri = recordingRef.current.getURI();
      recordingRef.current = null;
      console.log("[MediaAttachment] recorded uri:", uri);
      if (!uri) throw new Error("No URI from recording");
      await addMedia(uri, "audio/m4a", "audio");
    } catch (err) {
      console.error("[MediaAttachment] stopRecording threw:", String(err));
      setUploadError("Could not save recording. Please try again.");
    }
  }

  function formatTime(s: number) {
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  function typeIcon(type: MediaType): "camera" | "mic" | "video" {
    if (type === "photo") return "camera";
    if (type === "audio") return "mic";
    return "video";
  }

  const countsByType: Record<MediaType, number> = { photo: 0, audio: 0, video: 0 };
  const labelIndices = attachments.map((a) => countsByType[a.mediaType]++);

  function typeLabel(type: MediaType, idx: number): string {
    if (type === "photo") return `Photo ${idx + 1}`;
    if (type === "audio") return `Audio clip ${idx + 1}`;
    return `Video ${idx + 1}`;
  }

  return (
    <View style={styles.container}>
      {attachments.length > 0 && (
        <View style={styles.attachmentList}>
          {attachments.map((att, i) => (
            <View
              key={i}
              style={[
                styles.attachmentRow,
                { backgroundColor: colors.secondary, borderColor: colors.border },
              ]}
            >
              <Feather name={typeIcon(att.mediaType)} size={15} color={colors.primary} />
              <Text
                style={[styles.attachmentLabel, { color: colors.foreground }]}
                numberOfLines={1}
              >
                {typeLabel(att.mediaType, labelIndices[i])}
              </Text>
              <TouchableOpacity
                onPress={() => onRemove(i)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Feather name="x" size={15} color={colors.mutedForeground} />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}

      {isUploading && (
        <View style={styles.uploadRow}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={[styles.uploadText, { color: colors.mutedForeground }]}>Uploading…</Text>
        </View>
      )}

      {!!uploadError && <Text style={styles.errorText}>{uploadError}</Text>}

      {!isUploading && (
        <View style={styles.addRow}>
          <TouchableOpacity
            style={[styles.addBtn, { backgroundColor: colors.secondary, borderColor: colors.border }]}
            onPress={handleAddPhoto}
            activeOpacity={0.8}
          >
            <Feather name="camera" size={15} color={colors.primary} />
            <Text style={[styles.addBtnText, { color: colors.foreground }]}>Photo</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.addBtn, { backgroundColor: colors.secondary, borderColor: colors.border }]}
            onPress={handleAddVideo}
            activeOpacity={0.8}
          >
            <Feather name="video" size={15} color={colors.primary} />
            <Text style={[styles.addBtnText, { color: colors.foreground }]}>Video</Text>
          </TouchableOpacity>

          {isRecording ? (
            <TouchableOpacity
              style={[styles.addBtn, styles.addBtnRecording]}
              onPress={handleStopRecording}
              activeOpacity={0.8}
            >
              <Feather name="square" size={15} color="#E84855" />
              <Text style={[styles.addBtnText, { color: "#E84855" }]}>
                {formatTime(recSeconds)}
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.addBtn, { backgroundColor: colors.secondary, borderColor: colors.border }]}
              onPress={handleStartRecording}
              activeOpacity={0.8}
            >
              <Feather name="mic" size={15} color={colors.primary} />
              <Text style={[styles.addBtnText, { color: colors.foreground }]}>Audio</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  attachmentList: { gap: 6 },
  attachmentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  attachmentLabel: { flex: 1, fontSize: 13, fontFamily: "Inter_500Medium" },
  uploadRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  uploadText: { fontSize: 13, fontFamily: "Inter_400Regular" },
  errorText: { fontSize: 12, fontFamily: "Inter_400Regular", color: "#E84855" },
  addRow: { flexDirection: "row", gap: 8 },
  addBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  addBtnRecording: {
    backgroundColor: "#FFE0E4",
    borderColor: "#E84855",
  },
  addBtnText: { fontSize: 12, fontFamily: "Inter_500Medium" },
});
