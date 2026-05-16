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
      <Stack.Screen name="choose" options={{ title: "Create a Memory" }} />
      <Stack.Screen name="index" options={{ title: "New Memory" }} />
      <Stack.Screen name="edit-entry" options={{ title: "Edit a Memory" }} />
      <Stack.Screen name="waypoints" options={{ title: "Add Stops" }} />
      <Stack.Screen name="share" options={{ title: "Share Your Memory", headerLeft: () => null }} />
    </Stack>
  );
}
