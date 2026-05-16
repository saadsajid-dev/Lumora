import { CameraView, useCameraPermissions } from "expo-camera";
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

interface Props {
  bearing: number;
  heading: number;
  distance: number | null;
  destinationTitle: string;
  isNearby: boolean;
  onArrived: () => void;
  firstTextHint: string | null;
  paddingTop: number;
  paddingBottom: number;
  creatorName: string;
}

function formatDist(d: number | null): string {
  if (d === null) return "Locating…";
  if (d < 1000) return `${Math.round(d)} m`;
  return `${(d / 1000).toFixed(1)} km`;
}

function getDirectionLabel(relativeAngle: number): string {
  const a = relativeAngle;
  if (a <= 22 || a >= 338) return "You're facing it  ✦";
  if (a < 68) return "Angle slightly right  →";
  if (a < 112) return "Turn right  →";
  if (a < 180) return "Look behind — right  ↷";
  if (a < 248) return "Look behind — left  ↶";
  if (a < 292) return "Turn left  ←";
  return "Angle slightly left  ←";
}

export function CameraImmersionView({
  bearing,
  heading,
  distance,
  destinationTitle,
  isNearby,
  onArrived,
  firstTextHint,
  paddingTop,
  paddingBottom,
  creatorName,
}: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const [showHint, setShowHint] = useState(false);

  const glowAnim = useRef(new Animated.Value(0)).current;
  const hintAnim = useRef(new Animated.Value(0)).current;
  const floatAnim = useRef(new Animated.Value(0)).current;
  const ringAnim = useRef(new Animated.Value(0)).current;
  const btnPulseAnim = useRef(new Animated.Value(1)).current;
  const arrowRotAnim = useRef(new Animated.Value(0)).current;
  const currentRotRef = useRef(0);

  const relativeAngle = (bearing - heading + 360) % 360;
  const isFacing = relativeAngle <= 22 || relativeAngle >= 338;

  // Arrow spring rotation
  useEffect(() => {
    let delta = relativeAngle - currentRotRef.current;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    const target = currentRotRef.current + delta;
    currentRotRef.current = target;
    Animated.spring(arrowRotAnim, {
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
        Animated.timing(glowAnim, { toValue: 1, duration: 1400, useNativeDriver: true }),
        Animated.timing(glowAnim, { toValue: 0.2, duration: 1400, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  // Expanding ring
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(ringAnim, { toValue: 1, duration: 2200, useNativeDriver: true }),
        Animated.delay(500),
        Animated.timing(ringAnim, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  // Hint reveal after 3 s
  useEffect(() => {
    if (!firstTextHint) return;
    setShowHint(false);
    hintAnim.setValue(0);
    const t = setTimeout(() => {
      setShowHint(true);
      Animated.timing(hintAnim, { toValue: 1, duration: 900, useNativeDriver: true }).start();
    }, 3000);
    return () => clearTimeout(t);
  }, [firstTextHint]);

  // Float oscillation for hint
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, { toValue: 1, duration: 2400, useNativeDriver: true }),
        Animated.timing(floatAnim, { toValue: 0, duration: 2400, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  // Arrived button pulse when nearby
  useEffect(() => {
    if (!isNearby) { btnPulseAnim.setValue(1); return; }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(btnPulseAnim, { toValue: 1.04, duration: 700, useNativeDriver: true }),
        Animated.timing(btnPulseAnim, { toValue: 1, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [isNearby]);

  if (!permission) return null;

  if (!permission.granted) {
    return (
      <View style={styles.permissionBox}>
        <LinearGradient
          colors={["rgba(10,2,5,0.95)", "rgba(30,8,16,0.98)"]}
          style={StyleSheet.absoluteFill}
        />
        <View style={[styles.permissionContent, { paddingTop: paddingTop + 60 }]}>
          <View style={styles.permissionIconRing}>
            <Feather name="camera" size={36} color="#E84855" />
          </View>
          <Text style={styles.permissionTitle}>Camera Immersion</Text>
          <Text style={styles.permissionBody}>
            See your memories in the world around you. Allow camera access to experience the full journey.
          </Text>
          <TouchableOpacity
            style={styles.permissionBtn}
            onPress={requestPermission}
            activeOpacity={0.85}
          >
            <Feather name="camera" size={15} color="#fff" />
            <Text style={styles.permissionBtnText}>Enable Camera</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const arrowRotate = arrowRotAnim.interpolate({
    inputRange: [-720, 720],
    outputRange: ["-720deg", "720deg"],
  });
  const ringScale = ringAnim.interpolate({ inputRange: [0, 1], outputRange: [0.6, 2.2] });
  const ringOpacity = ringAnim.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0.65, 0.3, 0] });
  const floatY = floatAnim.interpolate({ inputRange: [0, 1], outputRange: [0, -10] });

  return (
    <View style={StyleSheet.absoluteFill}>
      {/* Live camera */}
      <CameraView style={StyleSheet.absoluteFill} facing="back" />

      {/* Top vignette (sky darkens for readability) */}
      <LinearGradient
        colors={["rgba(0,0,0,0.78)", "rgba(0,0,0,0.20)", "transparent"]}
        style={styles.vignetteTop}
        pointerEvents="none"
      />
      {/* Bottom vignette */}
      <LinearGradient
        colors={["transparent", "rgba(0,0,0,0.55)", "rgba(0,0,0,0.88)"]}
        style={styles.vignetteBottom}
        pointerEvents="none"
      />

      {/* ── Destination label (below transparent header) ── */}
      <View
        style={[styles.topCard, { paddingTop: paddingTop + 72 }]}
        pointerEvents="none"
      >
        <Text style={styles.topCardEyebrow}>HEADING TO</Text>
        <Text style={styles.topCardTitle} numberOfLines={2}>
          {destinationTitle}
        </Text>
        {distance !== null && (
          <View style={styles.distancePill}>
            <Feather name="navigation" size={11} color="#E84855" />
            <Text style={styles.distancePillText}>{formatDist(distance)}</Text>
          </View>
        )}
      </View>

      {/* ── Directional arrow ── */}
      <View style={styles.arrowCenter} pointerEvents="none">
        {/* Expanding ring */}
        <Animated.View
          style={[
            styles.pulsingRing,
            { opacity: ringOpacity, transform: [{ scale: ringScale }] },
          ]}
        />
        {/* Ambient glow disc */}
        <Animated.View style={[styles.arrowGlow, { opacity: glowAnim }]} />
        {/* Arrow rotates to point at target */}
        <Animated.View style={[styles.arrowWrap, { transform: [{ rotate: arrowRotate }] }]}>
          <View style={styles.arrowHead} />
          <View style={styles.arrowStem} />
        </Animated.View>
        {/* Direction label */}
        <View style={[styles.directionPill, isFacing && styles.directionPillActive]}>
          <Text style={[styles.directionLabel, isFacing && styles.directionLabelActive]}>
            {getDirectionLabel(relativeAngle)}
          </Text>
        </View>
      </View>

      {/* ── Floating memory hint (first text block) ── */}
      {showHint && firstTextHint ? (
        <Animated.View
          style={[
            styles.hintCard,
            { opacity: hintAnim, transform: [{ translateY: floatY }] },
          ]}
          pointerEvents="none"
        >
          <Text style={styles.hintQuote}>"</Text>
          <Text style={styles.hintText} numberOfLines={3}>
            {firstTextHint.length > 110
              ? firstTextHint.slice(0, 107) + "…"
              : firstTextHint}
          </Text>
          <Text style={styles.hintCreator}>— {creatorName}</Text>
        </Animated.View>
      ) : null}

      {/* ── Bottom — arrived button ── */}
      <View style={[styles.bottomArea, { paddingBottom: paddingBottom + 8 }]}>
        <Animated.View style={{ width: "100%", transform: [{ scale: btnPulseAnim }] }}>
          <TouchableOpacity
            style={[
              styles.arrivedBtn,
              {
                backgroundColor: isNearby
                  ? "#E84855"
                  : "rgba(255,255,255,0.09)",
                borderColor: isNearby
                  ? "rgba(232,72,85,0.5)"
                  : "rgba(255,255,255,0.15)",
                shadowOpacity: isNearby ? 0.5 : 0,
              },
            ]}
            onPress={onArrived}
            disabled={!isNearby}
            activeOpacity={0.85}
          >
            <Feather
              name="map-pin"
              size={18}
              color={isNearby ? "#fff" : "rgba(255,255,255,0.3)"}
            />
            <Text
              style={[
                styles.arrivedBtnText,
                { color: isNearby ? "#fff" : "rgba(255,255,255,0.3)" },
              ]}
            >
              {isNearby ? "I'm Here!" : "Keep walking…"}
            </Text>
          </TouchableOpacity>
        </Animated.View>
        <Text style={styles.creatorCredit}>A memory by {creatorName}</Text>
      </View>
    </View>
  );
}

const CORAL = "#E84855";

const styles = StyleSheet.create({
  // Permission screen
  permissionBox: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "flex-start",
  },
  permissionContent: {
    alignItems: "center",
    paddingHorizontal: 36,
    gap: 18,
    zIndex: 1,
    flex: 1,
    justifyContent: "center",
  },
  permissionIconRing: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: "rgba(232,72,85,0.12)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(232,72,85,0.28)",
  },
  permissionTitle: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    color: "#fff",
    textAlign: "center",
    letterSpacing: -0.3,
  },
  permissionBody: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.55)",
    textAlign: "center",
    lineHeight: 24,
  },
  permissionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: CORAL,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 28,
    marginTop: 4,
  },
  permissionBtnText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },

  // Vignettes
  vignetteTop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 220,
    zIndex: 1,
  },
  vignetteBottom: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 300,
    zIndex: 1,
  },

  // Top destination card
  topCard: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    alignItems: "center",
    paddingHorizontal: 28,
    gap: 6,
    zIndex: 2,
  },
  topCardEyebrow: {
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.50)",
    letterSpacing: 2.5,
  },
  topCardTitle: {
    fontSize: 26,
    fontFamily: "Inter_700Bold",
    color: "#fff",
    textAlign: "center",
    textShadowColor: "rgba(0,0,0,0.55)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 10,
    letterSpacing: -0.2,
  },
  distancePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderWidth: 0.5,
    borderColor: "rgba(255,255,255,0.2)",
    marginTop: 2,
  },
  distancePillText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },

  // Center arrow area
  arrowCenter: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  pulsingRing: {
    position: "absolute",
    width: 148,
    height: 148,
    borderRadius: 74,
    borderWidth: 1.5,
    borderColor: "rgba(232,72,85,0.75)",
  },
  arrowGlow: {
    position: "absolute",
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "rgba(232,72,85,0.28)",
  },
  arrowWrap: {
    alignItems: "center",
    marginBottom: 6,
  },
  arrowHead: {
    width: 0,
    height: 0,
    borderLeftWidth: 20,
    borderRightWidth: 20,
    borderBottomWidth: 42,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderBottomColor: CORAL,
    alignSelf: "center",
    shadowColor: CORAL,
    shadowOpacity: 0.7,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },
  arrowStem: {
    width: 11,
    height: 26,
    backgroundColor: CORAL,
    alignSelf: "center",
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    shadowColor: CORAL,
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 4,
  },
  directionPill: {
    marginTop: 22,
    backgroundColor: "rgba(0,0,0,0.42)",
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderWidth: 0.5,
    borderColor: "rgba(255,255,255,0.14)",
  },
  directionPillActive: {
    backgroundColor: "rgba(232,72,85,0.22)",
    borderColor: "rgba(232,72,85,0.45)",
  },
  directionLabel: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.72)",
    letterSpacing: 0.2,
  },
  directionLabelActive: {
    color: "#fff",
    fontFamily: "Inter_600SemiBold",
  },

  // Floating memory hint
  hintCard: {
    position: "absolute",
    left: 22,
    right: 22,
    bottom: 168,
    backgroundColor: "rgba(255,255,255,0.09)",
    borderRadius: 22,
    paddingHorizontal: 22,
    paddingVertical: 18,
    borderWidth: 0.5,
    borderColor: "rgba(255,255,255,0.18)",
    zIndex: 3,
  },
  hintQuote: {
    fontSize: 44,
    color: CORAL,
    opacity: 0.5,
    fontFamily: "Inter_700Bold",
    lineHeight: 44,
    marginBottom: -12,
    marginLeft: -2,
  },
  hintText: {
    fontSize: 16,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.92)",
    lineHeight: 25,
    letterSpacing: 0.15,
  },
  hintCreator: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.45)",
    marginTop: 10,
  },

  // Bottom arrived area
  bottomArea: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 16,
    gap: 10,
    alignItems: "center",
    zIndex: 4,
  },
  arrivedBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    borderRadius: 18,
    paddingVertical: 18,
    gap: 8,
    borderWidth: 0.5,
    shadowColor: CORAL,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  arrivedBtnText: {
    fontSize: 17,
    fontFamily: "Inter_600SemiBold",
  },
  creatorCredit: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.38)",
    letterSpacing: 0.2,
  },
});
