import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
import {
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/hooks/useColors";

export default function ShareScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { tourCode } = useLocalSearchParams<{ tourCode: string }>();
  const [copied, setCopied] = useState(false);

  const paddingBottom = Platform.OS === "web" ? 34 : insets.bottom + 24;

  async function handleCopy() {
    if (!tourCode) return;
    await Clipboard.setStringAsync(tourCode);
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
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
  content: { flex: 1, alignItems: "center", justifyContent: "center", gap: 20 },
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
  instructions: { width: "100%", gap: 12 },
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
