import React from "react";
import { StyleSheet, View, ViewStyle } from "react-native";
import MapView, { Circle, Marker } from "react-native-maps";

interface Props {
  currentPos: { lat: number; lng: number } | null;
  target: { latitude: number; longitude: number };
  style?: ViewStyle;
}

export default function MiniMap({ currentPos, target, style }: Props) {
  const latDelta = currentPos
    ? Math.abs(currentPos.lat - target.latitude) * 2.8 + 0.004
    : 0.006;
  const lngDelta = currentPos
    ? Math.abs(currentPos.lng - target.longitude) * 2.8 + 0.004
    : 0.006;

  const centerLat = currentPos
    ? (currentPos.lat + target.latitude) / 2
    : target.latitude;
  const centerLng = currentPos
    ? (currentPos.lng + target.longitude) / 2
    : target.longitude;

  return (
    <View style={[styles.wrapper, style]}>
      <MapView
        style={styles.map}
        region={{
          latitude: centerLat,
          longitude: centerLng,
          latitudeDelta: latDelta,
          longitudeDelta: lngDelta,
        }}
        scrollEnabled={false}
        zoomEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        showsUserLocation={false}
        showsPointsOfInterest={false}
        showsBuildings={false}
        showsCompass={false}
        showsScale={false}
        showsTraffic={false}
      >
        {currentPos && (
          <Circle
            center={{ latitude: currentPos.lat, longitude: currentPos.lng }}
            radius={18}
            fillColor="rgba(0, 122, 255, 0.35)"
            strokeColor="#007AFF"
            strokeWidth={2}
          />
        )}
        <Marker
          coordinate={{ latitude: target.latitude, longitude: target.longitude }}
          pinColor="#E84855"
        />
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderRadius: 16,
    overflow: "hidden",
    height: 180,
  },
  map: {
    flex: 1,
  },
});
