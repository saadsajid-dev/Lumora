import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Clipboard from "expo-clipboard";
import * as DocumentPicker from "expo-document-picker";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUpdateTour } from "@workspace/api-client-react";
import { useColors } from "@/hooks/useColors";
import { uploadMedia } from "@/utils/uploadMedia";

type UploadState = "idle" | "picking" | "uploading" | "done" | "error";

export default function ShareScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { tourCode, tourId } = useLocalSearchParams<{ tourCode: string; tourId: string }>();
  const [copied, setCopied] = useState(false);

  const [uploadState, setUploadState] = useState<UploadState>("idle");
  const [soundtrackName, setSoundtrackName] = useState<string | null>(null);

  const updateTour = useUpdateTour();

  const paddingBottom = Platform.OS === "web" ? 34 : insets.bottom + 24;

  async function handleCopy() {
    if (!tourCode) return;
    await Clipboard.setStringAsync(tourCode);
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleAddSoundtrack() {
    if (!tourId) return;
    setUploadState("picking");
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "audio/*",
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) {
        setUploadState("idle");
        return;
      }
      const asset = result.assets[0];
      setUploadState("uploading");
      const objectPath = await uploadMedia(
        asset.uri,
        asset.mimeType ?? "audio/mpeg",
        asset.name
      );
      await updateTour.mutateAsync({
        id: Number(tourId),
        data: { soundtrackUrl: objectPath },
      });
      setSoundtrackName(asset.name);
      setUploadState("done");
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      setUploadState("error");
      Alert.alert("Upload failed", "Could not upload the soundtrack. Please try again.");
    }
  }

  function handleRemoveSoundtrack() {
    if (!tourId) return;
    updateTour.mutate({ id: Number(tourId), data: { soundtrackUrl: null } });
    setSoundtrackName(null);
    setUploadState("idle");
  }

  function handleDone() {
    router.dismissAll();
    router.replace("/(tabs)");
  }

  return (
    <LinearGradient
      colors={["#FFF9F8", "#FFE0E4"]}
      style={[styles.gradient, { paddingBottom }]}
    >
      <View style={styles.content}>
        <View style={[styles.successIcon, { backgroundColor: "#FFF0EE" }]}>
          <Feather name="check-circle" size={48} color={colors.success} />
        </View>

        <Text style={[styles.title, { color: colors.foreground }]}>
          Your tour is ready!
        </Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          Share this code with the person you made it for. They'll enter it in the app to begin their adventure.
        </Text>

        <TouchableOpacity
          style={[styles.codeCard, { backgroundColor: colors.card, borderColor: colors.border }]}
          onPress={handleCopy}
          activeOpacity={0.85}
        >
          <Text style={[styles.code, { color: colors.primary }]}>
            {tourCode ?? "------"}
          </Text>
          <View style={[styles.copyBadge, { backgroundColor: copied ? colors.success : colors.secondary }]}>
            <Feather
              name={copied ? "check" : "copy"}
              size={16}
              color={copied ? colors.successForeground : colors.primary}
            />
            <Text style={[styles.copyText, { color: copied ? colors.successForeground : colors.primary }]}>
              {copied ? "Copied!" : "Copy"}
            </Text>
          </View>
        </TouchableOpacity>

        {/* ── Soundtrack section ── */}
        <View style={[styles.soundtrackCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.soundtrackHeader}>
            <Feather name="music" size={16} color={colors.primary} />
            <Text style={[styles.soundtrackTitle, { color: colors.foreground }]}>
              Ambient Soundtrack
            </Text>
            <Text style={[styles.soundtrackBadge, { color: colors.mutedForeground }]}>
              optional
            </Text>
          </View>

          <Text style={[styles.soundtrackDesc, { color: colors.mutedForeground }]}>
            Add a music file that plays softly throughout the journey, fading during voice &amp; video moments.
          </Text>

          {uploadState === "done" && soundtrackName ? (
            <View style={styles.soundtrackDone}>
              <View style={styles.soundtrackFile}>
                <Feather name="headphones" size={14} color={colors.success} />
                <Text style={[styles.soundtrackFileName, { color: colors.foreground }]} numberOfLines={1}>
                  {soundtrackName}
                </Text>
              </View>
              <TouchableOpacity onPress={handleRemoveSoundtrack} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Feather name="x" size={16} color={colors.mutedForeground} />
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              style={[
                styles.soundtrackBtn,
                { backgroundColor: colors.secondary, borderColor: colors.border },
                (uploadState === "picking" || uploadState === "uploading") && { opacity: 0.6 },
              ]}
              onPress={handleAddSoundtrack}
              disabled={uploadState === "picking" || uploadState === "uploading"}
              activeOpacity={0.8}
            >
              {uploadState === "uploading" ? (
                <>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={[styles.soundtrackBtnText, { color: colors.primary }]}>
                    Uploading…
                  </Text>
                </>
              ) : (
                <>
                  <Feather name="upload" size={14} color={colors.primary} />
                  <Text style={[styles.soundtrackBtnText, { color: colors.primary }]}>
                    {uploadState === "error" ? "Try again" : "Choose audio file"}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.instructions}>
          <InstructionRow
            number="1"
            text="Share this code via message, email, or however you like"
            colors={colors}
          />
          <InstructionRow
            number="2"
            text='They open Lumora and tap "Discover a Memory"'
            colors={colors}
          />
          <InstructionRow
            number="3"
            text="They follow the GPS guide to each location and discover your messages"
            colors={colors}
          />
        </View>
      </View>

      <TouchableOpacity
        style={[styles.doneButton, { backgroundColor: colors.primary }]}
        onPress={handleDone}
        activeOpacity={0.85}
      >
        <Text style={styles.doneText}>Done</Text>
      </TouchableOpacity>
    </LinearGradient>
  );
}

function InstructionRow({ number, text, colors }: { number: string; text: string; colors: any }) {
  return (
    <View style={styles.instructionRow}>
      <View style={[styles.instructionNum, { backgroundColor: colors.secondary }]}>
        <Text style={[styles.instructionNumText, { color: colors.primary }]}>{number}</Text>
      </View>
      <Text style={[styles.instructionText, { color: colors.mutedForeground }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  gradient: { flex: 1, paddingHorizontal: 24 },
  content: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16 },
  successIcon: {
    width: 96,
    height: 96,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 26, fontFamily: "Inter_700Bold", textAlign: "center" },
  subtitle: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 22,
    maxWidth: 300,
  },
  codeCard: {
    alignItems: "center",
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 24,
    gap: 12,
    width: "100%",
  },
  code: {
    fontSize: 44,
    fontFamily: "Inter_700Bold",
    letterSpacing: 8,
  },
  copyBadge: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 6,
  },
  copyText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  // Soundtrack
  soundtrackCard: {
    width: "100%",
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 16,
    gap: 10,
  },
  soundtrackHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  soundtrackTitle: { fontSize: 15, fontFamily: "Inter_600SemiBold", flex: 1 },
  soundtrackBadge: { fontSize: 11, fontFamily: "Inter_400Regular" },
  soundtrackDesc: { fontSize: 13, fontFamily: "Inter_400Regular", lineHeight: 18 },
  soundtrackBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignSelf: "flex-start",
  },
  soundtrackBtnText: { fontSize: 14, fontFamily: "Inter_500Medium" },
  soundtrackDone: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  soundtrackFile: { flex: 1, flexDirection: "row", alignItems: "center", gap: 6 },
  soundtrackFileName: { flex: 1, fontSize: 13, fontFamily: "Inter_400Regular" },
  // Instructions
  instructions: { width: "100%", gap: 10 },
  instructionRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  instructionNum: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  instructionNumText: { fontSize: 13, fontFamily: "Inter_700Bold" },
  instructionText: { flex: 1, fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 20 },
  doneButton: {
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center",
    marginTop: 8,
  },
  doneText: { fontSize: 17, fontFamily: "Inter_600SemiBold", color: "#fff" },
});
