import { Stack } from "expo-router";
import { View } from "react-native";
import { LumoraGuide } from "@/components/LumoraGuide";

export default function TabLayout() {
  return (
    <View style={{ flex: 1 }}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="create" />
        <Stack.Screen name="receive" />
      </Stack>
      <LumoraGuide />
    </View>
  );
}
