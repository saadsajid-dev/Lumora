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
  onMapRef?: (ref: MapView) => void;
  onRegionChangeComplete?: () => void;
}

// Cinematic marker accent colors per stop index
const STOP_COLORS = ["#E84855", "#FF9F1C", "rgba(150,100,200,0.9)"];
const STOP_GLOW_RGBA = [
  "rgba(232,72,85,0.18)",
  "rgba(255,159,28,0.18)",
  "rgba(150,100,200,0.18)",
];

function stopColor(index: number): string {
  return STOP_COLORS[index % STOP_COLORS.length];
}
function stopGlow(index: number): string {
  return STOP_GLOW_RGBA[index % STOP_GLOW_RGBA.length];
}

function GlowMarker({
  number,
  color,
  glowBg,
  label,
}: {
  number: number;
  color: string;
  glowBg: string;
  label?: string;
}) {
  return (
    <View style={markerStyles.root}>
      {/* Outer glow ring */}
      <View style={[markerStyles.outerGlow, { backgroundColor: glowBg }]} />
      {/* Middle ring */}
      <View style={[markerStyles.midRing, { borderColor: color }]} />
      {/* Inner numbered circle */}
      <View style={[markerStyles.inner, { backgroundColor: color }]}>
        <Text style={markerStyles.num}>{number}</Text>
      </View>
      {/* Floating label */}
      {label ? (
        <View style={[markerStyles.label, { borderColor: color + "30" }]}>
          <Text style={markerStyles.labelText} numberOfLines={1}>
            {label}
          </Text>
          <View style={[markerStyles.labelEditDot, { backgroundColor: color }]} />
        </View>
      ) : null}
    </View>
  );
}

function PendingMarker() {
  return (
    <View style={markerStyles.root}>
      {/* Amber glow */}
      <View style={[markerStyles.outerGlow, { backgroundColor: "rgba(255,159,28,0.22)" }]} />
      <View style={[markerStyles.midRing, { borderColor: "rgba(255,159,28,0.7)" }]} />
      <View style={[markerStyles.inner, { backgroundColor: "#FF9F1C" }]}>
        <Feather name="plus" size={14} color="#fff" />
      </View>
      {/* Label is rendered as an animated overlay in waypoints.tsx, not here */}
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
  onMapRef,
  onRegionChangeComplete,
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
            latitude: 20,
            longitude: 0,
            latitudeDelta: 120,
            longitudeDelta: 120,
          }
        }
        showsUserLocation
        onPress={(e) => onPress(e.nativeEvent.coordinate)}
        onMapReady={() => { if (mapRef.current && onMapRef) onMapRef(mapRef.current); }}
        onRegionChangeComplete={onRegionChangeComplete}
      >
        {/* Confirmed waypoint markers */}
        {waypoints.map((wp, i) => {
          const color = stopColor(i);
          const label = wp.locationRef || wp.title;
          return (
            <Marker
              key={`${wp.id}-${wp.title}-${wp.locationRef}`}
              coordinate={{ latitude: wp.latitude, longitude: wp.longitude }}
              anchor={{ x: 0.5, y: 1 }}
              tracksViewChanges={false}
              onPress={() => onWaypointPress?.(wp)}
            >
              <GlowMarker number={i + 1} color={color} glowBg={stopGlow(i)} label={label} />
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

        {/* Soft glow route lines */}
        {waypoints.length > 1 && (
          <>
            {/* Outer glow */}
            <Polyline
              key={`poly-glow-${waypoints.length}`}
              coordinates={polyCoords}
              strokeColor="rgba(232,72,85,0.12)"
              strokeWidth={8}
            />
            {/* Core line */}
            <Polyline
              key={`poly-core-${waypoints.length}`}
              coordinates={polyCoords}
              strokeColor="rgba(232,72,85,0.55)"
              strokeWidth={1.5}
            />
          </>
        )}
      </MapView>
    </View>
  );
}

const markerStyles = StyleSheet.create({
  root: {
    alignItems: "center",
    paddingBottom: 6,
  },
  outerGlow: {
    position: "absolute",
    top: -7,
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "rgba(232,72,85,0.18)",
  },
  midRing: {
    position: "absolute",
    top: -3,
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: "rgba(232,72,85,0.35)",
    backgroundColor: "transparent",
  },
  inner: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.35)",
  },
  num: {
    fontSize: 13,
    fontFamily: "Inter_700Bold",
    color: "#fff",
    lineHeight: 16,
  },
  label: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(8,1,4,0.88)",
    borderRadius: 9,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginTop: 5,
    borderWidth: 1,
    borderColor: "rgba(232,72,85,0.2)",
    maxWidth: 140,
  },
  labelText: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.88)",
    flexShrink: 1,
  },
  labelEditDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    flexShrink: 0,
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
