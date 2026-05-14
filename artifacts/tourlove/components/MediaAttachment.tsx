import { Feather } from "@expo/vector-icons";
import { Audio } from "expo-av";
import * as ImagePicker from "expo-image-picker";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { useColors } from "@/hooks/useColors";
import { uploadMedia } from "@/utils/uploadMedia";

export type MediaType = "photo" | "audio" | "video";

interface Props {
  onMedia: (objectPath: string, mediaType: MediaType) => void;
  onClear: () => void;
}

type UploadState = "idle" | "uploading" | "done" | "error";

export default function MediaAttachment({ onMedia, onClear }: Props) {
  const colors = useColors();

  const [mediaType, setMediaType] = useState<MediaType | null>(null);
  const [localUri, setLocalUri] = useState<string | null>(null);
  const [uploadState, setUploadState] = useState<UploadState>("idle");

  // Audio recording
  const recordingRef = useRef<Audio.Recording | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Audio playback
  const soundRef = useRef<Audio.Sound | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    return () => {
      timerRef.current && clearInterval(timerRef.current);
      soundRef.current?.unloadAsync();
      recordingRef.current?.stopAndUnloadAsync();
    };
  }, []);

  async function handlePickPhoto() {
    console.log("[MediaAttachment] handlePickPhoto: requesting permissions");
    Alert.alert("Add Photo", "Choose a source", [
      {
        text: "Camera",
        onPress: async () => {
          try {
            console.log("[MediaAttachment] Camera selected — requesting camera permission");
            const { status } = await ImagePicker.requestCameraPermissionsAsync();
            console.log("[MediaAttachment] camera permission status:", status);
            if (status !== "granted") {
              Alert.alert("Permission needed", "Allow camera access to take a photo.");
              return;
            }
            const result = await ImagePicker.launchCameraAsync({
              mediaTypes: "images",
              allowsEditing: true,
              quality: 0.82,
            });
            console.log("[MediaAttachment] launchCameraAsync canceled:", result.canceled);
            if (!result.canceled && result.assets[0]) {
              const asset = result.assets[0];
              console.log("[MediaAttachment] photo asset uri:", asset.uri, "mimeType:", asset.mimeType);
              await handleMediaPicked(asset.uri, asset.mimeType ?? "image/jpeg", "photo");
            }
          } catch (err) {
            console.error("[MediaAttachment] Camera onPress threw:", String(err));
            setUploadState("error");
          }
        },
      },
      {
        text: "Photo Library",
        onPress: async () => {
          try {
            console.log("[MediaAttachment] Photo Library selected — requesting media library permission");
            const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
            console.log("[MediaAttachment] media library permission status:", status);
            if (status !== "granted") {
              Alert.alert("Permission needed", "Allow photo library access to attach a photo.");
              return;
            }
            const result = await ImagePicker.launchImageLibraryAsync({
              mediaTypes: "images",
              allowsEditing: true,
              quality: 0.82,
            });
            console.log("[MediaAttachment] launchImageLibraryAsync canceled:", result.canceled);
            if (!result.canceled && result.assets[0]) {
              const asset = result.assets[0];
              console.log("[MediaAttachment] photo asset uri:", asset.uri, "mimeType:", asset.mimeType);
              await handleMediaPicked(asset.uri, asset.mimeType ?? "image/jpeg", "photo");
            }
          } catch (err) {
            console.error("[MediaAttachment] Photo Library onPress threw:", String(err));
            setUploadState("error");
          }
        },
      },
      { text: "Cancel", style: "cancel" },
    ]);
  }

  async function handlePickVideo() {
    console.log("[MediaAttachment] handlePickVideo: requesting media library permission");
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    console.log("[MediaAttachment] video media library permission status:", status);
    if (status !== "granted") {
      Alert.alert("Permission needed", "Allow photo library access to attach a video.");
      return;
    }
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: "videos",
        videoMaxDuration: 60,
      });
      console.log("[MediaAttachment] launchImageLibraryAsync (video) canceled:", result.canceled);
      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        console.log("[MediaAttachment] video asset uri:", asset.uri, "mimeType:", asset.mimeType);
        await handleMediaPicked(asset.uri, asset.mimeType ?? "video/mp4", "video");
      }
    } catch (err) {
      console.error("[MediaAttachment] handlePickVideo threw:", String(err));
      setUploadState("error");
    }
  }

  async function handleMediaPicked(uri: string, mimeType: string, type: MediaType) {
    console.log(`[MediaAttachment] handleMediaPicked: type="${type}" uri="${uri}" mimeType="${mimeType}"`);
    setMediaType(type);
    setLocalUri(uri);
    setUploadState("uploading");
    try {
      const objectPath = await uploadMedia(uri, mimeType);
      console.log(`[MediaAttachment] upload SUCCESS — objectPath="${objectPath}"`);
      setUploadState("done");
      onMedia(objectPath, type);
    } catch (err) {
      console.error("[MediaAttachment] uploadMedia threw:", String(err));
      setUploadState("error");
    }
  }

  async function handleStartRecording() {
    try {
      console.log("[MediaAttachment] handleStartRecording: requesting mic permission");
      const { status } = await Audio.requestPermissionsAsync();
      console.log("[MediaAttachment] mic permission status:", status);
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
      setMediaType("audio");
      timerRef.current = setInterval(() => setRecSeconds((s) => s + 1), 1000);
      console.log("[MediaAttachment] recording started");
    } catch (err) {
      console.error("[MediaAttachment] handleStartRecording threw:", String(err));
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
      console.log("[MediaAttachment] handleStopRecording: recorded uri =", uri);
      if (!uri) throw new Error("No URI from recording");
      setLocalUri(uri);
      setUploadState("uploading");
      const objectPath = await uploadMedia(uri, "audio/m4a");
      setUploadState("done");
      onMedia(objectPath, "audio");
    } catch (err) {
      console.error("[MediaAttachment] handleStopRecording threw:", String(err));
      setUploadState("error");
    }
  }

  async function handlePlayPause() {
    if (!localUri) return;
    if (isPlaying) {
      await soundRef.current?.pauseAsync();
      setIsPlaying(false);
      return;
    }
    if (!soundRef.current) {
      const { sound } = await Audio.Sound.createAsync(
        { uri: localUri },
        {},
        (status) => {
          if (!status.isLoaded || status.didJustFinish) setIsPlaying(false);
        }
      );
      soundRef.current = sound;
    }
    await soundRef.current.playAsync();
    setIsPlaying(true);
  }

  function handleClear() {
    timerRef.current && clearInterval(timerRef.current);
    soundRef.current?.unloadAsync();
    soundRef.current = null;
    recordingRef.current?.stopAndUnloadAsync();
    recordingRef.current = null;
    setMediaType(null);
    setLocalUri(null);
    setUploadState("idle");
    setIsRecording(false);
    setRecSeconds(0);
    setIsPlaying(false);
    onClear();
  }

  function formatTime(s: number) {
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  if (!mediaType) {
    return (
      <View style={styles.row}>
        <Text style={[styles.label, { color: colors.mutedForeground }]}>Attach:</Text>
        <TouchableOpacity
          style={[styles.chip, { backgroundColor: colors.background, borderColor: colors.border }]}
          onPress={handlePickPhoto}
        >
          <Feather name="camera" size={15} color={colors.primary} />
          <Text style={[styles.chipText, { color: colors.foreground }]}>Photo</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.chip, { backgroundColor: colors.background, borderColor: colors.border }]}
          onPress={
            isRecording
              ? handleStopRecording
              : handleStartRecording
          }
        >
          <Feather name="mic" size={15} color={colors.primary} />
          <Text style={[styles.chipText, { color: colors.foreground }]}>Audio</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.chip, { backgroundColor: colors.background, borderColor: colors.border }]}
          onPress={handlePickVideo}
        >
          <Feather name="video" size={15} color={colors.primary} />
          <Text style={[styles.chipText, { color: colors.foreground }]}>Video</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (mediaType === "audio") {
    return (
      <View
        style={[
          styles.previewRow,
          { backgroundColor: colors.background, borderColor: colors.border },
        ]}
      >
        <View style={[styles.audioIcon, { backgroundColor: "#FFF0EE" }]}>
          <Feather name="mic" size={16} color={colors.primary} />
        </View>
        {isRecording ? (
          <>
            <View style={styles.recDot} />
            <Text style={[styles.recLabel, { color: colors.primary }]}>
              {formatTime(recSeconds)}
            </Text>
            <TouchableOpacity
              style={[styles.stopBtn, { backgroundColor: colors.primary }]}
              onPress={handleStopRecording}
            >
              <Feather name="square" size={13} color="#fff" />
              <Text style={styles.stopBtnText}>Stop</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Text style={[styles.previewLabel, { color: colors.foreground }]}>
              {uploadState === "uploading"
                ? "Uploading…"
                : uploadState === "done"
                ? `Audio · ${formatTime(recSeconds)}`
                : uploadState === "error"
                ? "Upload failed"
                : `Audio · ${formatTime(recSeconds)}`}
            </Text>
            {uploadState === "uploading" ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : uploadState === "done" ? (
              <TouchableOpacity onPress={handlePlayPause} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Feather
                  name={isPlaying ? "pause" : "play"}
                  size={18}
                  color={colors.primary}
                />
              </TouchableOpacity>
            ) : null}
          </>
        )}
        <TouchableOpacity onPress={handleClear} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Feather name="x" size={18} color={colors.mutedForeground} />
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.previewRow,
        { backgroundColor: colors.background, borderColor: colors.border },
      ]}
    >
      {localUri && mediaType === "photo" ? (
        <Image source={{ uri: localUri }} style={styles.thumb} />
      ) : (
        <View style={[styles.audioIcon, { backgroundColor: "#FFF0EE" }]}>
          <Feather name="video" size={16} color={colors.primary} />
        </View>
      )}
      <Text style={[styles.previewLabel, { color: colors.foreground }]} numberOfLines={1}>
        {uploadState === "uploading"
          ? "Uploading…"
          : uploadState === "done"
          ? mediaType === "photo"
            ? "Photo added"
            : "Video added"
          : uploadState === "error"
          ? "Upload failed — tap × to retry"
          : mediaType === "photo"
          ? "Photo"
          : "Video"}
      </Text>
      {uploadState === "uploading" ? (
        <ActivityIndicator size="small" color={colors.primary} />
      ) : null}
      <TouchableOpacity onPress={handleClear} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
        <Feather name="x" size={18} color={colors.mutedForeground} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  label: { fontSize: 13, fontFamily: "Inter_500Medium" },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1.5,
  },
  chipText: { fontSize: 13, fontFamily: "Inter_500Medium" },
  previewRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  thumb: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: "#f0f0f0",
  },
  audioIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  previewLabel: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  recDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#FF3B30",
    marginRight: 2,
  },
  recLabel: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  stopBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  stopBtnText: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: "#fff" },
});
