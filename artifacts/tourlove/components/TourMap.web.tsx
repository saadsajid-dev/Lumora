import { Feather } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import type { Waypoint } from "@workspace/api-client-react";
import { useColors } from "@/hooks/useColors";

interface MarkerCoord {
  latitude: number;
  longitude: number;
}

interface TourMapProps {
  initialRegion: { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number } | null;
  waypoints: Waypoint[];
  pendingCoord: MarkerCoord | null;
  onPress: (coord: MarkerCoord) => void;
  flyTo?: { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number } | null;
  onWaypointPress?: (wp: Waypoint) => void;
  onMapRef?: (ref: unknown) => void;
  onRegionChangeComplete?: () => void;
}

export default function TourMap({ waypoints }: TourMapProps) {
  const colors = useColors();
  return (
    <View style={[styles.container, { backgroundColor: colors.muted }]}>
      <Feather name="smartphone" size={40} color={colors.mutedForeground} />
      <Text style={[styles.title, { color: colors.foreground }]}>
        Open on your phone
      </Text>
      <Text style={[styles.sub, { color: colors.mutedForeground }]}>
        Tap the map to pin tour locations. Works on the mobile app.
      </Text>
      {waypoints.length > 0 && (
        <Text style={[styles.count, { color: colors.primary }]}>
          {waypoints.length} stop{waypoints.length !== 1 ? "s" : ""} added
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 32,
  },
  title: { fontSize: 18, fontFamily: "Inter_700Bold", textAlign: "center" },
  sub: { fontSize: 14, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 20 },
  count: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
});
