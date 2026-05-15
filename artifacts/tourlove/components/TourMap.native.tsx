import React, { useEffect, useRef } from "react";
import { StyleSheet, View, Text } from "react-native";
import MapView, { Marker, Polyline, type Region } from "react-native-maps";
import type { Waypoint } from "@workspace/api-client-react";

// ─── ISOLATION FLAG ────────────────────────────────────────────────────────
// Set DEBUG_NO_MAP = true to replace the entire MapView with a blank grey box.
// Use for binary crash isolation: if crash disappears → map is the culprit.
const DEBUG_NO_MAP = false;
// ──────────────────────────────────────────────────────────────────────────

interface MarkerCoord {
  latitude: number;
  longitude: number;
}

interface TourMapProps {
  initialRegion: Region | null;
  waypoints: Waypoint[];
  pendingCoord: MarkerCoord | null;
  onPress: (coord: MarkerCoord) => void;
  flyTo?: Region | null;
}

export default function TourMap({
  initialRegion,
  waypoints,
  pendingCoord,
  onPress,
  flyTo,
}: TourMapProps) {
  const mapRef = useRef<MapView>(null);

  useEffect(() => {
    if (flyTo && mapRef.current) {
      mapRef.current.animateToRegion(flyTo, 700);
    }
  }, [flyTo]);

  if (DEBUG_NO_MAP) {
    return (
      <View style={[styles.container, styles.debugBox]}>
        <Text style={styles.debugText}>
          MAP DISABLED (DEBUG){"\n"}
          {waypoints.length} stops · pending: {pendingCoord ? "yes" : "no"}
        </Text>
      </View>
    );
  }

  // Stability notes vs original:
  //
  // • lineDashPattern removed — known EXC_BAD_ACCESS on iOS when a dashed
  //   Polyline's coordinate array is updated in-place on react-native-maps@1.18
  //
  // • key={`poly-${waypoints.length}`} — forces unmount+remount of the native
  //   MKPolyline whenever the point count changes instead of issuing an in-place
  //   coordinate update, which sidesteps the CGPathRef race on the render thread
  //
  // • tracksViewChanges={false} — prevents MapView from scanning all annotation
  //   views on every React state change (reduces redundant native layout passes)

  const polyCoords = waypoints.map((wp) => ({
    latitude: wp.latitude,
    longitude: wp.longitude,
  }));

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialRegion={
          initialRegion ?? {
            latitude: 37.7749,
            longitude: -122.4194,
            latitudeDelta: 0.05,
            longitudeDelta: 0.05,
          }
        }
        showsUserLocation
        onPress={(e) => onPress(e.nativeEvent.coordinate)}
      >
        {waypoints.map((wp, i) => (
          <Marker
            key={wp.id}
            coordinate={{ latitude: wp.latitude, longitude: wp.longitude }}
            title={`${i + 1}. ${wp.title}`}
            pinColor={
              i === 0 ? "#34C759" : i === waypoints.length - 1 ? "#E84855" : "#007AFF"
            }
            tracksViewChanges={false}
          />
        ))}

        {pendingCoord && (
          <Marker
            coordinate={pendingCoord}
            pinColor="#FF9F1C"
            title="New Stop"
            tracksViewChanges={false}
          />
        )}

        {waypoints.length > 1 && (
          <Polyline
            key={`poly-${waypoints.length}`}
            coordinates={polyCoords}
            strokeColor="#E84855"
            strokeWidth={2.5}
          />
        )}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  debugBox: {
    backgroundColor: "#ccc",
    alignItems: "center",
    justifyContent: "center",
  },
  debugText: {
    fontSize: 14,
    color: "#333",
    textAlign: "center",
    fontFamily: "monospace",
  },
});
