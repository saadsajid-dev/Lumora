import { Feather } from "@expo/vector-icons";
import React, { useEffect, useRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import MapView, { Marker, Polyline, type Region } from "react-native-maps";
import type { Waypoint } from "@workspace/api-client-react";

// ─── ISOLATION FLAG ────────────────────────────────────────────────────────
// Set DEBUG_NO_MAP = true to replace MapView with a blank grey box.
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
function stopColor(i: number) { return STOP_COLORS[i] ?? STOP_COLORS[0]; }

// ─── Dark map style (Android / Google Maps) ────────────────────────────────
const DARK_MAP_STYLE = [
  { elementType: "geometry",            stylers: [{ color: "#1a0a0f" }] },
  { elementType: "labels.text.fill",    stylers: [{ color: "#7a5c62" }] },
  { elementType: "labels.text.stroke",  stylers: [{ color: "#1a0a0f" }] },
  { featureType: "road",                elementType: "geometry",           stylers: [{ color: "#2c1a1f" }] },
  { featureType: "road",                elementType: "geometry.stroke",    stylers: [{ color: "#3a2028" }] },
  { featureType: "road",                elementType: "labels.text.fill",   stylers: [{ color: "#9b7a82" }] },
  { featureType: "road.highway",        elementType: "geometry",           stylers: [{ color: "#3a1a22" }] },
  { featureType: "road.highway",        elementType: "geometry.stroke",    stylers: [{ color: "#4a2030" }] },
  { featureType: "water",               elementType: "geometry",           stylers: [{ color: "#0d0508" }] },
  { featureType: "water",               elementType: "labels.text.fill",   stylers: [{ color: "#515c6d" }] },
  { featureType: "poi",                 elementType: "geometry",           stylers: [{ color: "#1c0e12" }] },
  { featureType: "poi",                 elementType: "labels.text.fill",   stylers: [{ color: "#6b4a52" }] },
  { featureType: "poi.park",            elementType: "geometry",           stylers: [{ color: "#0f0a0c" }] },
  { featureType: "poi.park",            elementType: "labels.text.fill",   stylers: [{ color: "#4e6350" }] },
  { featureType: "transit",             elementType: "geometry",           stylers: [{ color: "#1a0e12" }] },
  { featureType: "administrative",      elementType: "geometry",           stylers: [{ color: "#2a1520" }] },
  { featureType: "administrative.country", elementType: "labels.text.fill", stylers: [{ color: "#9d7a80" }] },
  { featureType: "administrative.locality", elementType: "labels.text.fill", stylers: [{ color: "#c9a0aa" }] },
];

// ─── Confirmed stop marker — glass label above + pill below ───────────────
function GlowMarker({ number, color }: { number: number; color: string }) {
  // Derive a faint tint from the accent colour for the label background glow
  const isAmber = color === "#FF9F1C";

  return (
    <View style={markerStyles.root}>
      {/* Cinematic glass label — floats above the pill */}
      <View
        style={[
          markerStyles.glassLabel,
          { borderColor: isAmber ? "rgba(255,159,28,0.38)" : "rgba(232,72,85,0.38)" },
        ]}
      >
        <View style={markerStyles.labelBody}>
          <Text style={markerStyles.labelCaps}>YOU WERE HERE</Text>
          <Text style={[markerStyles.labelHandwritten, { color }]}>
            {"leave something behind →"}
          </Text>
        </View>
      </View>

      {/* Slim stem */}
      <View style={[markerStyles.stem, { backgroundColor: color + "66" }]} />

      {/* Pill marker with soft glow shadow */}
      <View
        style={[
          markerStyles.pill,
          {
            backgroundColor: color,
            shadowColor: color,
            shadowOpacity: 0.85,
            shadowRadius: 14,
            shadowOffset: { width: 0, height: 0 },
          },
        ]}
      >
        <Text style={markerStyles.pillNum}>{number}</Text>
      </View>
    </View>
  );
}

// ─── Pending (unconfirmed) marker — bare amber pill ───────────────────────
function PendingMarker() {
  return (
    <View style={markerStyles.pendingRoot}>
      <View
        style={[
          markerStyles.pill,
          {
            backgroundColor: "#FF9F1C",
            shadowColor: "#FF9F1C",
            shadowOpacity: 0.75,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: 0 },
          },
        ]}
      >
        <Feather name="plus" size={13} color="#fff" />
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
          MAP DISABLED{"\n"}
          {waypoints.length} stops · pending: {pendingCoord ? "yes" : "no"}
        </Text>
      </View>
    );
  }

  // Stability notes:
  //
  // • lineDashPattern omitted — EXC_BAD_ACCESS on iOS with react-native-maps@1.18
  //   when a dashed Polyline's coordinate array is updated in-place.
  //
  // • key={`poly-*-${waypoints.length}`} — forces full unmount+remount of the
  //   native MKPolyline whenever the point count changes, avoiding the race.
  //
  // • tracksViewChanges={false} — the GlowMarker label text never changes after
  //   creation, so this is safe and avoids redundant native layout passes.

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
        customMapStyle={DARK_MAP_STYLE}
        userInterfaceStyle="dark"
        onPress={(e) => onPress(e.nativeEvent.coordinate)}
      >
        {/* Confirmed stop markers */}
        {waypoints.map((wp, i) => (
          <Marker
            key={`${wp.id}-${i}`}
            coordinate={{ latitude: wp.latitude, longitude: wp.longitude }}
            anchor={{ x: 0.5, y: 1 }}
            tracksViewChanges={false}
            onPress={() => onWaypointPress?.(wp)}
          >
            <GlowMarker number={i + 1} color={stopColor(i)} />
          </Marker>
        ))}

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

        {/* Route connection — soft lavender, NOT coral */}
        {waypoints.length > 1 && (
          <>
            {/* Wide translucent outer glow */}
            <Polyline
              key={`poly-glow-${waypoints.length}`}
              coordinates={polyCoords}
              strokeColor="rgba(180,120,220,0.1)"
              strokeWidth={10}
            />
            {/* Thin core — neutral cinematic violet */}
            <Polyline
              key={`poly-core-${waypoints.length}`}
              coordinates={polyCoords}
              strokeColor="rgba(180,120,220,0.52)"
              strokeWidth={1.5}
            />
          </>
        )}
      </MapView>
    </View>
  );
}

const markerStyles = StyleSheet.create({
  // Root — label at top, stem, pill at bottom (anchor y:1 = bottom of pill)
  root: {
    alignItems: "center",
    paddingBottom: 2,
  },

  // Cinematic glass label
  glassLabel: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(6,1,3,0.88)",
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
    maxWidth: 190,
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  labelBody: { flex: 1, gap: 2 },
  labelCaps: {
    fontSize: 9,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.38)",
    letterSpacing: 2.2,
  },
  labelHandwritten: {
    fontSize: 17,
    fontFamily: "Caveat_400Regular",
    lineHeight: 21,
  },

  // Stem connecting label to pill
  stem: {
    width: 1.5,
    height: 7,
    borderRadius: 1,
  },

  // Pill / rounded-rect marker
  pill: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
    minWidth: 34,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.32)",
    elevation: 5,
  },
  pillNum: {
    fontSize: 14,
    fontFamily: "Inter_700Bold",
    color: "#fff",
    lineHeight: 17,
  },

  // Pending marker root
  pendingRoot: {
    alignItems: "center",
    paddingBottom: 2,
  },
});

const styles = StyleSheet.create({
  container: { flex: 1 },
  debugBox: {
    backgroundColor: "#1a0a0f",
    alignItems: "center",
    justifyContent: "center",
  },
  debugText: {
    fontSize: 14,
    color: "#ccc",
    textAlign: "center",
    fontFamily: "monospace",
  },
});
