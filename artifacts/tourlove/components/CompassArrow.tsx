import React, { useEffect, useRef } from "react";
import { Animated, View, StyleSheet, Text } from "react-native";

const CORAL = "#E84855";

interface CompassArrowProps {
  bearing: number;
  heading: number;
  distance: number | null;
}

export function CompassArrow({ bearing, heading, distance }: CompassArrowProps) {
  const rotationAnim = useRef(new Animated.Value(0)).current;
  const currentRotation = useRef(0);
  const glowAnim = useRef(new Animated.Value(0.4)).current;
  const ringAnim = useRef(new Animated.Value(0)).current;

  const relativeAngle = (bearing - heading + 360) % 360;

  // Arrow rotation spring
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

  // Glow pulse
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, { toValue: 1, duration: 1600, useNativeDriver: true }),
        Animated.timing(glowAnim, { toValue: 0.3, duration: 1600, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  // Expanding ring
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(ringAnim, { toValue: 1, duration: 2400, useNativeDriver: true }),
        Animated.delay(600),
        Animated.timing(ringAnim, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  const rotate = rotationAnim.interpolate({
    inputRange: [-720, 720],
    outputRange: ["-720deg", "720deg"],
  });

  const ringScale = ringAnim.interpolate({ inputRange: [0, 1], outputRange: [0.55, 2.1] });
  const ringOpacity = ringAnim.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.7, 0.3, 0] });

  function formatDistance(d: number | null): string {
    if (d === null) return "Locating…";
    if (d < 1000) return `${Math.round(d)} m`;
    return `${(d / 1000).toFixed(1)} km`;
  }

  return (
    <View style={styles.container}>
      {/* Atmospheric glass ring */}
      <View style={styles.outerRing}>
        {/* Pulsing background ring */}
        <Animated.View
          style={[
            styles.pulsingRing,
            { opacity: ringOpacity, transform: [{ scale: ringScale }] },
          ]}
        />

        {/* Glow blob */}
        <Animated.View style={[styles.glowBlob, { opacity: glowAnim }]} />

        {/* Inner glass disc */}
        <View style={styles.innerDisc}>
          {/* Arrow */}
          <Animated.View style={{ transform: [{ rotate }] }}>
            <View style={styles.arrowWrap}>
              <View style={styles.arrowHead} />
              <View style={styles.arrowStem} />
            </View>
          </Animated.View>
        </View>
      </View>

      {/* Distance readout */}
      <Text style={styles.distance}>{formatDistance(distance)}</Text>
      <Text style={styles.distanceLabel}>to next stop</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    gap: 14,
  },

  outerRing: {
    width: 210,
    height: 210,
    borderRadius: 105,
    borderWidth: 1,
    borderColor: "rgba(232,72,85,0.35)",
    backgroundColor: "rgba(232,72,85,0.05)",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: CORAL,
    shadowOpacity: 0.18,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 0 },
    elevation: 6,
  },

  pulsingRing: {
    position: "absolute",
    width: 160,
    height: 160,
    borderRadius: 80,
    borderWidth: 1.5,
    borderColor: "rgba(232,72,85,0.65)",
  },

  glowBlob: {
    position: "absolute",
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: "rgba(232,72,85,0.15)",
  },

  innerDisc: {
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: "rgba(15,5,10,0.72)",
    borderWidth: 0.5,
    borderColor: "rgba(255,255,255,0.10)",
    alignItems: "center",
    justifyContent: "center",
  },

  arrowWrap: {
    alignItems: "center",
  },
  arrowHead: {
    width: 0,
    height: 0,
    borderLeftWidth: 18,
    borderRightWidth: 18,
    borderBottomWidth: 38,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderBottomColor: CORAL,
    shadowColor: CORAL,
    shadowOpacity: 0.75,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },
  arrowStem: {
    width: 10,
    height: 24,
    backgroundColor: CORAL,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    shadowColor: CORAL,
    shadowOpacity: 0.55,
    shadowRadius: 8,
    elevation: 4,
  },

  distance: {
    fontSize: 34,
    fontFamily: "Inter_700Bold",
    color: "#fff",
    letterSpacing: -0.5,
    textShadowColor: "rgba(0,0,0,0.4)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  distanceLabel: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.42)",
    letterSpacing: 0.3,
    marginTop: -8,
  },
});
