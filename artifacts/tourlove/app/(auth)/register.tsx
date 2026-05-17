import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/context/AuthContext";

const API_BASE = `https://${process.env.EXPO_PUBLIC_DOMAIN}/api`;

export default function RegisterScreen() {
  const insets = useSafeAreaInsets();
  const { login } = useAuth();

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail]             = useState("");
  const [password, setPassword]       = useState("");
  const [loading, setLoading]         = useState(false);
  const [showPw, setShowPw]           = useState(false);

  const emailRef    = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);

  const pt = Platform.OS === "web" ? 60 : insets.top + 16;
  const pb = Platform.OS === "web" ? 40 : insets.bottom + 16;

  async function handleRegister() {
    const trimName  = displayName.trim();
    const trimEmail = email.trim().toLowerCase();
    if (!trimName || !trimEmail || !password) {
      Alert.alert("Missing fields", "Please fill in all fields.");
      return;
    }
    if (password.length < 8) {
      Alert.alert("Password too short", "Your password must be at least 8 characters.");
      return;
    }
    setLoading(true);
    try {
      const resp = await fetch(`${API_BASE}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimEmail, password, displayName: trimName }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        Alert.alert("Registration failed", data.error ?? "Could not create your account.");
        return;
      }
      await login(data.token, data.user);
      router.replace("/(tabs)");
    } catch (e) {
      Alert.alert("Connection error", "Could not reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <LinearGradient colors={["#0D0307", "#1C0812", "#2A1220"]} style={[styles.gradient, { paddingTop: pt, paddingBottom: pb }]}>
      {/* Back */}
      <TouchableOpacity style={styles.back} onPress={() => router.back()}>
        <Feather name="chevron-left" size={22} color="rgba(255,255,255,0.6)" />
        <Text style={styles.backText}>Back</Text>
      </TouchableOpacity>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.body}>
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Text style={styles.title}>Create account</Text>
            <Text style={styles.sub}>Start crafting memories that last</Text>
          </View>

          <View style={styles.form}>
            <View style={styles.field}>
              <Text style={styles.label}>Your name</Text>
              <TextInput
                style={styles.input}
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="e.g. Sofia"
                placeholderTextColor="rgba(255,255,255,0.25)"
                autoCapitalize="words"
                returnKeyType="next"
                onSubmitEditing={() => emailRef.current?.focus()}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Email</Text>
              <TextInput
                ref={emailRef}
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                placeholderTextColor="rgba(255,255,255,0.25)"
                autoCapitalize="none"
                keyboardType="email-address"
                autoComplete="email"
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Password</Text>
              <View style={styles.inputRow}>
                <TextInput
                  ref={passwordRef}
                  style={[styles.input, { flex: 1 }]}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="At least 8 characters"
                  placeholderTextColor="rgba(255,255,255,0.25)"
                  secureTextEntry={!showPw}
                  autoComplete="new-password"
                  returnKeyType="go"
                  onSubmitEditing={handleRegister}
                />
                <TouchableOpacity style={styles.eyeBtn} onPress={() => setShowPw((v) => !v)}>
                  <Feather name={showPw ? "eye-off" : "eye"} size={16} color="rgba(255,255,255,0.4)" />
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.primaryBtn, loading && { opacity: 0.6 }]}
              onPress={handleRegister}
              disabled={loading}
              activeOpacity={0.88}
            >
              {loading
                ? <ActivityIndicator color="#fff" />
                : <Text style={styles.primaryBtnText}>Create account</Text>
              }
            </TouchableOpacity>

            <Text style={styles.disclaimer}>
              By creating an account you agree to keep your memories kind and your intentions genuine.
            </Text>
          </View>

          <TouchableOpacity onPress={() => router.push("/(auth)/login")} style={styles.switchRow}>
            <Text style={styles.switchText}>Already have an account? </Text>
            <Text style={styles.switchLink}>Sign in</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

const inputStyle = {
  backgroundColor: "rgba(255,255,255,0.06)",
  borderWidth: 1,
  borderColor: "rgba(255,255,255,0.12)",
  borderRadius: 12,
  paddingHorizontal: 16,
  paddingVertical: 14,
  color: "#fff",
  fontSize: 16,
  fontFamily: "Inter_400Regular",
} as const;

const styles = StyleSheet.create({
  gradient:    { flex: 1, paddingHorizontal: 24 },
  back:        { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 8 },
  backText:    { fontSize: 15, color: "rgba(255,255,255,0.6)", fontFamily: "Inter_400Regular" },
  body:        { flex: 1 },
  header:      { gap: 8, marginBottom: 32, marginTop: 24 },
  title:       { fontSize: 32, fontFamily: "Inter_700Bold", color: "#fff", letterSpacing: -0.5 },
  sub:         { fontSize: 15, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.5)" },
  form:        { gap: 16 },
  field:       { gap: 8 },
  label:       { fontSize: 13, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.6)" },
  input:       inputStyle,
  inputRow:    { flexDirection: "row", alignItems: "center" },
  eyeBtn:      { position: "absolute", right: 14, padding: 4 },
  primaryBtn: {
    backgroundColor: "#E84855",
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
    marginTop: 8,
    shadowColor: "#E84855",
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  primaryBtnText: { fontSize: 17, fontFamily: "Inter_600SemiBold", color: "#fff" },
  disclaimer: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.25)",
    textAlign: "center",
    lineHeight: 16,
    marginTop: 4,
  },
  switchRow:   { flexDirection: "row", alignItems: "center", justifyContent: "center", marginTop: 32, marginBottom: 8 },
  switchText:  { fontSize: 14, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.4)" },
  switchLink:  { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#E84855" },
});
