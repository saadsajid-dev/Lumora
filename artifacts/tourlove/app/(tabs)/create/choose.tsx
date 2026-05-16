import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import React from "react";
import {
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/hooks/useColors";

export default function ChooseCreateScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const paddingBottom = Platform.OS === "web" ? 34 : insets.bottom + 24;

  function handleCreateNew() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push("/(tabs)/create");
  }

  function handleEditExisting() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push("/(tabs)/create/edit-entry");
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingBottom }]}>
      <View style={styles.hero}>
        <Text style={[styles.heroTitle, { color: colors.foreground }]}>
          What would you like to do?
        </Text>
        <Text style={[styles.heroSub, { color: colors.mutedForeground }]}>
          Start a new memory or refine one you've already crafted.
        </Text>
      </View>

      <View style={styles.cards}>
        {/* Create New */}
        <TouchableOpacity
          style={[styles.card, { backgroundColor: colors.card }]}
          onPress={handleCreateNew}
          activeOpacity={0.85}
        >
          <View style={[styles.iconWrap, { backgroundColor: "#FFF0EE" }]}>
            <Feather name="map" size={28} color={colors.primary} />
          </View>
          <View style={styles.cardText}>
            <Text style={[styles.cardTitle, { color: colors.foreground }]}>
              Create New Memory
            </Text>
            <Text style={[styles.cardSub, { color: colors.mutedForeground }]}>
              Craft a brand new story for someone you love
            </Text>
          </View>
          <Feather name="chevron-right" size={20} color={colors.mutedForeground} />
        </TouchableOpacity>

        {/* Edit Existing */}
        <TouchableOpacity
          style={[styles.card, { backgroundColor: colors.card }]}
          onPress={handleEditExisting}
          activeOpacity={0.85}
        >
          <View style={[styles.iconWrap, { backgroundColor: "#FFF8EC" }]}>
            <Feather name="edit-2" size={28} color={colors.accent} />
          </View>
          <View style={styles.cardText}>
            <Text style={[styles.cardTitle, { color: colors.foreground }]}>
              Edit Existing Memory
            </Text>
            <Text style={[styles.cardSub, { color: colors.mutedForeground }]}>
              Refine a memory you've already created — up to 3 times
            </Text>
          </View>
          <Feather name="chevron-right" size={20} color={colors.mutedForeground} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 24,
    gap: 32,
  },
  hero: {
    alignItems: "center",
    gap: 8,
    paddingTop: 8,
  },
  heroTitle: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
    textAlign: "center",
  },
  heroSub: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 20,
    maxWidth: 280,
  },
  cards: { gap: 14 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 20,
    padding: 20,
    gap: 16,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  cardText: { flex: 1, gap: 4 },
  cardTitle: { fontSize: 17, fontFamily: "Inter_600SemiBold" },
  cardSub: { fontSize: 13, fontFamily: "Inter_400Regular", lineHeight: 18 },
});
