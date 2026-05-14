import { Feather } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View, ViewStyle } from "react-native";
import { useColors } from "@/hooks/useColors";

interface Props {
  currentPos: { lat: number; lng: number } | null;
  target: { latitude: number; longitude: number };
  style?: ViewStyle;
}

export default function MiniMap({ currentPos, target, style }: Props) {
  const colors = useColors();
  return (
    <View style={[styles.wrapper, { backgroundColor: colors.secondary, borderColor: colors.border }, style]}>
      <Feather name="map" size={28} color={colors.mutedForeground} />
      <Text style={[styles.label, { color: colors.mutedForeground }]}>
        {currentPos
          ? `${currentPos.lat.toFixed(4)}, ${currentPos.lng.toFixed(4)}`
          : "Locating..."}
      </Text>
      <Text style={[styles.target, { color: colors.primary }]}>
        → {target.latitude.toFixed(4)}, {target.longitude.toFixed(4)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    height: 100,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  label: { fontSize: 13, fontFamily: "Inter_400Regular" },
  target: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
});
