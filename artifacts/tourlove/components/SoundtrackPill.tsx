import { Feather } from "@expo/vector-icons";
import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, TouchableOpacity, View, ViewStyle } from "react-native";

import { useSoundtrack } from "@/context/SoundtrackContext";

interface Props {
  style?: ViewStyle;
}

export function SoundtrackPill({ style }: Props) {
  const { isLoaded, isMuted, toggleMute } = useSoundtrack();

  const b1 = useRef(new Animated.Value(0.4)).current;
  const b2 = useRef(new Animated.Value(0.7)).current;
  const b3 = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    if (!isLoaded || isMuted) {
      [b1, b2, b3].forEach((b) =>
        Animated.timing(b, { toValue: 0.3, duration: 320, useNativeDriver: false }).start()
      );
      return;
    }

    const loop = (bar: Animated.Value, lo: number, hi: number, dur: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(bar, { toValue: hi, duration: dur, useNativeDriver: false }),
          Animated.timing(bar, { toValue: lo, duration: dur, useNativeDriver: false }),
        ])
      );

    const a1 = loop(b1, 0.18, 1.0, 480);
    const a2 = loop(b2, 0.30, 1.0, 350);
    const a3 = loop(b3, 0.22, 0.92, 430);
    a1.start();
    a2.start();
    a3.start();

    return () => { a1.stop(); a2.stop(); a3.stop(); };
  }, [isLoaded, isMuted]);

  if (!isLoaded) return null;

  return (
    <TouchableOpacity
      style={[styles.pill, style]}
      onPress={toggleMute}
      activeOpacity={0.78}
      hitSlop={{ top: 10, bottom: 10, left: 12, right: 12 }}
    >
      {!isMuted && (
        <View style={styles.waveRow}>
          {([b1, b2, b3] as Animated.Value[]).map((bar, i) => (
            <Animated.View
              key={i}
              style={[
                styles.bar,
                {
                  height: bar.interpolate({
                    inputRange: [0, 1],
                    outputRange: [3, 15],
                  }),
                },
              ]}
            />
          ))}
        </View>
      )}
      <Feather
        name={isMuted ? "volume-x" : "volume-2"}
        size={12}
        color={isMuted ? "rgba(255,255,255,0.45)" : "rgba(255,255,255,0.85)"}
      />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(12,4,8,0.58)",
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 0.5,
    borderColor: "rgba(255,255,255,0.14)",
  },
  waveRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2.5,
    height: 15,
  },
  bar: {
    width: 2.5,
    borderRadius: 2,
    backgroundColor: "#E84855",
    opacity: 0.85,
  },
});
