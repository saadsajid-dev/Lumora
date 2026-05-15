import React, { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import MapView, { Marker, Polyline, type Region } from "react-native-maps";
import type { Waypoint } from "@workspace/api-client-react";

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
          />
        ))}
        {pendingCoord && (
          <Marker coordinate={pendingCoord} pinColor="#FF9F1C" title="New Stop" />
        )}
        {waypoints.length > 1 && (
          <Polyline
            coordinates={waypoints.map((wp) => ({
              latitude: wp.latitude,
              longitude: wp.longitude,
            }))}
            strokeColor="#E84855"
            strokeWidth={2.5}
            lineDashPattern={[8, 4]}
          />
        )}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
