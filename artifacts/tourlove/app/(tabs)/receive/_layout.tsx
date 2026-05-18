import { Stack } from "expo-router";
import { useColors } from "@/hooks/useColors";

export default function ReceiveLayout() {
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
      <Stack.Screen name="invitation" options={{ headerShown: false }} />
      <Stack.Screen name="navigate" options={{ headerShown: false }} />
      <Stack.Screen name="reopen" options={{ headerShown: false }} />
    </Stack>
  );
}
