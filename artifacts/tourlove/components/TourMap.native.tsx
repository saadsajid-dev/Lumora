import React, { useEffect, useRef } from "react";
import { StyleSheet, View, Text } from "react-native";
import MapView, { Marker, Polyline, type Region } from "react-native-maps";
import type { Waypoint } from "@workspace/api-client-react";

// ─── ISOLATION FLAG ────────────────────────────────────────────────────────
// Set DEBUG_NO_MAP = true to replace the entire MapView with a blank grey
// box. Use this to binary-isolate whether the crash is inside react-native-maps
// or elsewhere. If crash disappears → map is the culprit. If crash continues
// → the issue is outside the map entirely.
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

  // ── Isolation logging ──────────────────────────────────────────────────
  const renderCount = useRef(0);
  renderCount.current += 1;
  console.log(
    `[TourMap] render #${renderCount.current} — waypoints=${waypoints.length} pending=${pendingCoord ? "yes" : "no"} flyTo=${flyTo ? "yes" : "no"}`
  );

  useEffect(() => {
    console.log(`[TourMap] waypoints changed → ${waypoints.length} stops, IDs=${waypoints.map(w => w.id).join(",")}`);
  }, [waypoints]);

  useEffect(() => {
    if (flyTo && mapRef.current) {
      console.log(`[TourMap] animateToRegion → lat=${flyTo.latitude.toFixed(4)}`);
      mapRef.current.animateToRegion(flyTo, 700);
    }
  }, [flyTo]);

  // ── DEBUG_NO_MAP: blank box replaces all of react-native-maps ─────────
  if (DEBUG_NO_MAP) {
    console.log("[TourMap] DEBUG_NO_MAP=true — rendering blank view");
    return (
      <View style={[styles.container, styles.debugBox]}>
        <Text style={styles.debugText}>
          MAP DISABLED (DEBUG){"\n"}
          {waypoints.length} stops in state{"\n"}
          pending: {pendingCoord ? "yes" : "no"}
        </Text>
      </View>
    );
  }

  // ── Normal map ─────────────────────────────────────────────────────────
  // KEY ISOLATION CHANGES vs the original:
  //
  // 1. Polyline has key={`poly-${waypoints.length}`}
  //    When the waypoint count changes (2→3, 3→4…) React unmounts + remounts
  //    the Polyline from scratch instead of UPDATING coordinates on the existing
  //    native MKPolyline. This avoids the known iOS crash in react-native-maps
  //    where updating a dashed-polyline's coordinate array deallocates the
  //    underlying CGPathRef while MKPolylineRenderer is still painting it.
  //
  // 2. lineDashPattern REMOVED entirely.
  //    lineDashPattern in react-native-maps@1.18.0 on iOS 17+ triggers a
  //    CALayer layout pass on the main thread that races the CGPath rebuild
  //    when coordinates change — resulting in an EXC_BAD_ACCESS with no JS
  //    red screen. Remove it first; restore it only after confirming stability.
  //
  // 3. tracksViewChanges={false} on all Markers.
  //    Without this, every React state change causes the MapView to scan all
  //    annotation views for visual changes (expensive). With 3+ markers this
  //    triggers continuous native layout passes that can interfere with
  //    concurrent Polyline updates.

  const polyCoords = waypoints.map((wp) => ({
    latitude: wp.latitude,
    longitude: wp.longitude,
  }));

  console.log(
    `[TourMap] rendering MapView — markers=${waypoints.length + (pendingCoord ? 1 : 0)} polylinePoints=${waypoints.length > 1 ? polyCoords.length : 0}`
  );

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
        {waypoints.map((wp, i) => {
          const pinColor =
            i === 0 ? "#34C759" : i === waypoints.length - 1 ? "#E84855" : "#007AFF";
          console.log(`[TourMap] Marker ${i + 1} key=${wp.id} pinColor=${pinColor}`);
          return (
            <Marker
              key={wp.id}
              coordinate={{ latitude: wp.latitude, longitude: wp.longitude }}
              title={`${i + 1}. ${wp.title}`}
              pinColor={pinColor}
              tracksViewChanges={false}
            />
          );
        })}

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
