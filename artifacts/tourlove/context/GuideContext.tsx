/**
 * GuideContext — tracks whether the guide icon discovery animation
 * has been shown to this user (once per device install).
 *
 * The onboarding poem is now the permanent welcome screen — this context
 * only manages the subtle home-screen discovery pulse for the ✦ guide icon.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const DISCOVERED_KEY = "lumora_guide_discovered_v1";

async function readDiscovered(): Promise<boolean> {
  try {
    if (Platform.OS === "web") return localStorage.getItem(DISCOVERED_KEY) === "1";
    return (await SecureStore.getItemAsync(DISCOVERED_KEY)) === "1";
  } catch {
    return false;
  }
}

async function writeDiscovered(): Promise<void> {
  try {
    if (Platform.OS === "web") {
      localStorage.setItem(DISCOVERED_KEY, "1");
      return;
    }
    await SecureStore.setItemAsync(DISCOVERED_KEY, "1");
  } catch {}
}

// ─── Context ──────────────────────────────────────────────────────────────────

interface GuideContextValue {
  /** null while still reading from storage */
  isGuideDiscovered: boolean | null;
  markGuideDiscovered: () => void;
}

const GuideContext = createContext<GuideContextValue>({
  isGuideDiscovered: null,
  markGuideDiscovered: () => {},
});

// ─── Provider ─────────────────────────────────────────────────────────────────

export function GuideProvider({ children }: { children: React.ReactNode }) {
  const [isGuideDiscovered, setIsGuideDiscovered] = useState<boolean | null>(null);

  useEffect(() => {
    readDiscovered().then((v) => setIsGuideDiscovered(v));
  }, []);

  const markGuideDiscovered = useCallback(() => {
    setIsGuideDiscovered(true);
    writeDiscovered();
  }, []);

  return (
    <GuideContext.Provider value={{ isGuideDiscovered, markGuideDiscovered }}>
      {children}
    </GuideContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useGuide(): GuideContextValue {
  return useContext(GuideContext);
}
