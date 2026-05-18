import { Feather } from "@expo/vector-icons";
import React, { useEffect, useRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import MapView, { Marker, Polyline, type Region } from "react-native-maps";
import type { Waypoint } from "@workspace/api-client-react";

// ─── ISOLATION FLAG ────────────────────────────────────────────────────────
// Set DEBUG_NO_MAP = true to replace the entire MapView with a blank grey box.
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
  onWaypointPress?: (wp: Waypoint) => void;
}

// Coral for stop 1, Amber for stop 2
const STOP_COLORS = ["#E84855", "#FF9F1C"];

function stopColor(index: number): string {
  return STOP_COLORS[index] ?? STOP_COLORS[0];
}

// ─── Confirmed stop marker — glass label above + numbered circle ──────────
function GlowMarker({ number, color }: { number: number; color: string }) {
  return (
    <View style={markerStyles.root}>
      {/* Cinematic glass label floats above the circle */}
      <View style={[markerStyles.glassLabel, { borderColor: color + "50" }]}>
        {/* Subtle colour glow behind the label */}
        <View style={[markerStyles.labelGlow, { backgroundColor: color + "12" }]} />
        <View style={markerStyles.labelText}>
          <Text style={markerStyles.labelCaps}>YOU WERE HERE</Text>
          <Text style={[markerStyles.labelHandwritten, { color }]}>
            drop something behind
          </Text>
        </View>
        <View style={[markerStyles.arrowBadge, { borderColor: color + "40" }]}>
          <Feather name="arrow-right" size={9} color={color} />
        </View>
      </View>

      {/* Thin stem connecting label to pin */}
      <View style={[markerStyles.stem, { backgroundColor: color + "55" }]} />

      {/* Numbered pin circle — anchor sits here (y:1 = bottom of View) */}
      <View
        style={[
          markerStyles.inner,
          {
            backgroundColor: color,
            shadowColor: color,
            shadowOpacity: 0.75,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: 0 },
          },
        ]}
      >
        <Text style={markerStyles.num}>{number}</Text>
      </View>
    </View>
  );
}

// ─── Pending (unconfirmed) marker — amber circle, no label ────────────────
function PendingMarker() {
  return (
    <View style={markerStyles.pendingRoot}>
      <View
        style={[
          markerStyles.inner,
          {
            backgroundColor: "#FF9F1C",
            shadowColor: "#FF9F1C",
            shadowOpacity: 0.7,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: 0 },
          },
        ]}
      >
        <Feather name="plus" size={14} color="#fff" />
      </View>
    </View>
  );
}

export default function TourMap({
  initialRegion,
  waypoints,
  pendingCoord,
  onPress,
  flyTo,
  onWaypointPress,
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

  // Stability notes:
  //
  // • lineDashPattern removed — known EXC_BAD_ACCESS on iOS when a dashed
  //   Polyline's coordinate array is updated in-place on react-native-maps@1.18
  //
  // • key={`poly-*-${waypoints.length}`} — forces unmount+remount of native
  //   MKPolyline whenever the point count changes, avoiding the CGPathRef race
  //
  // • tracksViewChanges={false} — prevents MapView scanning all annotation
  //   views on every React state change (reduces redundant native layout passes)
  //
  // • The GlowMarker label text never changes after creation, so
  //   tracksViewChanges={false} is safe for confirmed stop markers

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
            latitude: 20,
            longitude: 0,
            latitudeDelta: 120,
            longitudeDelta: 120,
          }
        }
        showsUserLocation
        onPress={(e) => onPress(e.nativeEvent.coordinate)}
      >
        {/* Confirmed waypoint markers */}
        {waypoints.map((wp, i) => {
          const color = stopColor(i);
          return (
            <Marker
              key={`${wp.id}-${i}`}
              coordinate={{ latitude: wp.latitude, longitude: wp.longitude }}
              anchor={{ x: 0.5, y: 1 }}
              tracksViewChanges={false}
              onPress={() => onWaypointPress?.(wp)}
            >
              <GlowMarker number={i + 1} color={color} />
            </Marker>
          );
        })}

        {/* Pending (unconfirmed) marker */}
        {pendingCoord && (
          <Marker
            coordinate={pendingCoord}
            anchor={{ x: 0.5, y: 1 }}
            tracksViewChanges={false}
          >
            <PendingMarker />
          </Marker>
        )}

        {/* Route lines — soft lavender/violet, NOT coral */}
        {waypoints.length > 1 && (
          <>
            {/* Outer glow */}
            <Polyline
              key={`poly-glow-${waypoints.length}`}
              coordinates={polyCoords}
              strokeColor="rgba(150,100,200,0.12)"
              strokeWidth={9}
            />
            {/* Core line */}
            <Polyline
              key={`poly-core-${waypoints.length}`}
              coordinates={polyCoords}
              strokeColor="rgba(150,100,200,0.5)"
              strokeWidth={1.5}
            />
          </>
        )}
      </MapView>
    </View>
  );
}

const markerStyles = StyleSheet.create({
  // Confirmed stop marker root — label on top, stem, circle at very bottom
  root: {
    alignItems: "center",
    // paddingBottom prevents the circle shadow from clipping
    paddingBottom: 2,
  },

  // Cinematic glass label
  glassLabel: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(6,1,3,0.86)",
    borderRadius: 13,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 8,
    maxWidth: 168,
    gap: 8,
    overflow: "hidden",
    // platform shadow
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  labelGlow: {
    position: "absolute",
    inset: 0,
    borderRadius: 13,
  },
  labelText: { flex: 1, gap: 2 },
  labelCaps: {
    fontSize: 9,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.38)",
    letterSpacing: 2,
  },
  labelHandwritten: {
    fontSize: 16,
    fontFamily: "Caveat_400Regular",
    lineHeight: 20,
  },
  arrowBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },

  // Stem connecting label to pin circle
  stem: {
    width: 1.5,
    height: 8,
  },

  // Numbered pin circle
  inner: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.38)",
  },
  num: {
    fontSize: 13,
    fontFamily: "Inter_700Bold",
    color: "#fff",
    lineHeight: 16,
  },

  // Pending marker root — just the circle, no label
  pendingRoot: {
    alignItems: "center",
    paddingBottom: 2,
  },
});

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
