import React from "react";
import { StyleSheet, View, ViewStyle } from "react-native";
import MapView, { Marker } from "react-native-maps";

interface Props {
  currentPos: { lat: number; lng: number } | null;
  target: { latitude: number; longitude: number };
  style?: ViewStyle;
}

export default function MiniMap({ currentPos, target, style }: Props) {
  const CLOSE_DELTA = 0.005;

  const distLat = currentPos ? Math.abs(currentPos.lat - target.latitude) : 0;
  const distLng = currentPos ? Math.abs(currentPos.lng - target.longitude) : 0;
  const spanLat = Math.max(distLat * 1.6 + CLOSE_DELTA, CLOSE_DELTA);
  const spanLng = Math.max(distLng * 1.6 + CLOSE_DELTA, CLOSE_DELTA);

  return (
    <View style={[styles.wrapper, style]}>
      <MapView
        style={styles.map}
        region={{
          latitude: target.latitude,
          longitude: target.longitude,
          latitudeDelta: spanLat,
          longitudeDelta: spanLng,
        }}
        scrollEnabled
        zoomEnabled
        rotateEnabled={false}
        pitchEnabled={false}
        showsUserLocation
        showsMyLocationButton={false}
        showsPointsOfInterest
        showsBuildings
        showsCompass={false}
        showsScale={false}
        showsTraffic={false}
      >
        <Marker
          coordinate={{ latitude: target.latitude, longitude: target.longitude }}
          pinColor="#E84855"
          tracksViewChanges={false}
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
