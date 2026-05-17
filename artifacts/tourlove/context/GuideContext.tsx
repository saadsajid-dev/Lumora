/**
 * GuideContext — tracks onboarding state and exposes it app-wide.
 * Onboarding is shown once per device (after first login/register).
 * Storage uses the same SecureStore / localStorage pattern as AuthContext.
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

const SEEN_KEY = "lumora_onboarding_v1";

async function readSeen(): Promise<boolean> {
  try {
    if (Platform.OS === "web") return localStorage.getItem(SEEN_KEY) === "1";
    return (await SecureStore.getItemAsync(SEEN_KEY)) === "1";
  } catch {
    return false;
  }
}

async function writeSeen(): Promise<void> {
  try {
    if (Platform.OS === "web") {
      localStorage.setItem(SEEN_KEY, "1");
      return;
    }
    await SecureStore.setItemAsync(SEEN_KEY, "1");
  } catch {}
}

// ─── Context interface ────────────────────────────────────────────────────────

interface GuideContextValue {
  /** null while still reading from storage */
  isOnboardingSeen: boolean | null;
  markOnboardingSeen: () => void;
}

const GuideContext = createContext<GuideContextValue>({
  isOnboardingSeen: null,
  markOnboardingSeen: () => {},
});

// ─── Provider ─────────────────────────────────────────────────────────────────

export function GuideProvider({ children }: { children: React.ReactNode }) {
  const [isOnboardingSeen, setIsOnboardingSeen] = useState<boolean | null>(null);

  useEffect(() => {
    readSeen().then((seen) => setIsOnboardingSeen(seen));
  }, []);

  const markOnboardingSeen = useCallback(() => {
    setIsOnboardingSeen(true);
    writeSeen();
  }, []);

  return (
    <GuideContext.Provider value={{ isOnboardingSeen, markOnboardingSeen }}>
      {children}
    </GuideContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useGuide(): GuideContextValue {
  return useContext(GuideContext);
}
