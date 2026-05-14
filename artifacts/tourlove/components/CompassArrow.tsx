import React, { useEffect, useRef } from "react";
import { Animated, View, StyleSheet, Text } from "react-native";
import { useColors } from "@/hooks/useColors";

interface CompassArrowProps {
  bearing: number;
  heading: number;
  distance: number | null;
}

export function CompassArrow({ bearing, heading, distance }: CompassArrowProps) {
  const colors = useColors();
  const rotationAnim = useRef(new Animated.Value(0)).current;
  const currentRotation = useRef(0);

  const relativeAngle = (bearing - heading + 360) % 360;

  useEffect(() => {
    let delta = relativeAngle - currentRotation.current;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    const target = currentRotation.current + delta;
    currentRotation.current = target;

    Animated.spring(rotationAnim, {
      toValue: target,
      useNativeDriver: true,
      damping: 15,
      stiffness: 80,
    }).start();
  }, [relativeAngle]);

  const rotate = rotationAnim.interpolate({
    inputRange: [-720, 720],
    outputRange: ["-720deg", "720deg"],
  });

  function formatDistance(d: number | null): string {
    if (d === null) return "Locating...";
    if (d < 1000) return `${Math.round(d)} m`;
    return `${(d / 1000).toFixed(1)} km`;
  }

  return (
    <View style={styles.container}>
      <View style={[styles.outerRing, { borderColor: colors.border }]}>
        <View style={[styles.innerCircle, { backgroundColor: colors.muted }]}>
          <Animated.View style={{ transform: [{ rotate }] }}>
            <View style={[styles.arrow, { borderBottomColor: colors.primary }]} />
            <View style={[styles.arrowTail, { backgroundColor: colors.primary }]} />
          </Animated.View>
        </View>
      </View>
      <Text style={[styles.distance, { color: colors.text }]}>
        {formatDistance(distance)}
      </Text>
      <Text style={[styles.distanceLabel, { color: colors.mutedForeground }]}>
        to next stop
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    gap: 12,
  },
  outerRing: {
    width: 200,
    height: 200,
    borderRadius: 100,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
  },
  innerCircle: {
    width: 176,
    height: 176,
    borderRadius: 88,
    alignItems: "center",
    justifyContent: "center",
  },
  arrow: {
    width: 0,
    height: 0,
    borderLeftWidth: 22,
    borderRightWidth: 22,
    borderBottomWidth: 44,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    alignSelf: "center",
  },
  arrowTail: {
    width: 14,
    height: 30,
    alignSelf: "center",
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
  },
  distance: {
    fontSize: 32,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.5,
  },
  distanceLabel: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
});
