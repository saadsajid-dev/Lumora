import { Stack } from "expo-router";
import { useColors } from "@/hooks/useColors";

export default function CreateLayout() {
  const colors = useColors();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.primary,
        headerTitleStyle: { fontFamily: "Inter_600SemiBold", color: colors.foreground },
        headerShadowVisible: false,
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="waypoints" options={{ headerShown: false }} />
      <Stack.Screen name="moment-composer" options={{ headerShown: false }} />
      <Stack.Screen name="soundtrack" options={{ headerShown: false }} />
      <Stack.Screen name="preview" options={{ headerShown: false }} />
      <Stack.Screen name="share" options={{ title: "Share Your Memory", headerLeft: () => null }} />
      <Stack.Screen name="waiting" options={{ headerShown: false }} />
      <Stack.Screen name="archive" options={{ headerShown: false }} />
    </Stack>
  );
}
