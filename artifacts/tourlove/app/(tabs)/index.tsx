import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Feather } from "@expo/vector-icons";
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

export default function HomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();

  const paddingTop =
    Platform.OS === "web" ? 67 : insets.top + 20;
  const paddingBottom =
    Platform.OS === "web" ? 34 : insets.bottom + 20;

  return (
    <LinearGradient
      colors={["#FFE0E4", "#FFF9F8", "#FFF9F8"]}
      style={[styles.gradient, { paddingTop, paddingBottom }]}
    >
      <View style={styles.header}>
        <View style={[styles.logoMark, { backgroundColor: colors.primary }]}>
          <Feather name="map-pin" size={22} color="#fff" />
        </View>
        <Text style={[styles.appName, { color: colors.primary }]}>Lumora</Text>
        <Text style={[styles.tagline, { color: colors.mutedForeground }]}>
          Pin memories. Share the journey.{"\n"}Let them find you in the world.
        </Text>
      </View>

      <View style={styles.cards}>
        <TouchableOpacity
          style={[styles.card, { backgroundColor: colors.card }]}
          onPress={() => router.push("/(tabs)/create/choose")}
          activeOpacity={0.85}
        >
          <View style={[styles.cardIcon, { backgroundColor: "#FFF0EE" }]}>
            <Feather name="map" size={28} color={colors.primary} />
          </View>
          <View style={styles.cardText}>
            <Text style={[styles.cardTitle, { color: colors.foreground }]}>
              Create a Memory
            </Text>
            <Text style={[styles.cardSub, { color: colors.mutedForeground }]}>
              Craft an immersive story they'll discover in real places
            </Text>
          </View>
          <Feather name="chevron-right" size={20} color={colors.mutedForeground} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.card, { backgroundColor: colors.card }]}
          onPress={() => router.push("/(tabs)/receive")}
          activeOpacity={0.85}
        >
          <View style={[styles.cardIcon, { backgroundColor: "#FFF8EC" }]}>
            <Feather name="gift" size={28} color={colors.accent} />
          </View>
          <View style={styles.cardText}>
            <Text style={[styles.cardTitle, { color: colors.foreground }]}>
              Discover a Memory
            </Text>
            <Text style={[styles.cardSub, { color: colors.mutedForeground }]}>
              Enter your code and experience the story they made for you
            </Text>
          </View>
          <Feather name="chevron-right" size={20} color={colors.mutedForeground} />
        </TouchableOpacity>
      </View>

      <View style={styles.footer}>
        <Text style={[styles.footerText, { color: colors.mutedForeground }]}>
          Stories that live in the world
        </Text>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: {
    flex: 1,
    paddingHorizontal: 24,
  },
  header: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    paddingBottom: 20,
  },
  logoMark: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
    shadowColor: "#E84855",
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  appName: {
    fontSize: 38,
    fontFamily: "Inter_700Bold",
    letterSpacing: -1,
  },
  tagline: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 22,
    marginTop: 4,
  },
  cards: {
    gap: 14,
    paddingBottom: 32,
  },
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
  cardIcon: {
    width: 56,
    height: 56,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  cardText: {
    flex: 1,
    gap: 4,
  },
  cardTitle: {
    fontSize: 17,
    fontFamily: "Inter_600SemiBold",
  },
  cardSub: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    lineHeight: 18,
  },
  footer: {
    alignItems: "center",
    paddingBottom: 8,
  },
  footerText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
});
