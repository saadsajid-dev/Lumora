/**
 * AuthContext — JWT-based auth for Lumora.
 *
 * Token is stored in expo-secure-store on native and falls back to
 * localStorage on web. The context exposes the current user and helpers
 * for login, register, and logout.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { setAuthTokenGetter } from "@workspace/api-client-react";

const TOKEN_KEY = "lumora_auth_token";

export interface AuthUser {
  id: number;
  email: string;
  displayName: string;
  createdAt: string;
}

interface AuthState {
  user: AuthUser | null;
  token: string | null;
  isLoading: boolean;
}

interface AuthContextValue extends AuthState {
  login: (token: string, user: AuthUser) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// ── Token storage (SecureStore on native, localStorage on web) ──────────────
async function readToken(): Promise<string | null> {
  try {
    if (Platform.OS === "web") return localStorage.getItem(TOKEN_KEY);
    return await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    return null;
  }
}

async function writeToken(token: string): Promise<void> {
  if (Platform.OS === "web") { localStorage.setItem(TOKEN_KEY, token); return; }
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

async function deleteToken(): Promise<void> {
  if (Platform.OS === "web") { localStorage.removeItem(TOKEN_KEY); return; }
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

// ── Provider ────────────────────────────────────────────────────────────────
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    token: null,
    isLoading: true,
  });

  // Keep a ref so the token getter closure is always fresh
  const tokenRef = useRef<string | null>(null);

  // Wire the generated API client to send the token on every request
  useEffect(() => {
    setAuthTokenGetter(() => tokenRef.current);
    return () => { setAuthTokenGetter(null); };
  }, []);

  // On mount: restore saved session
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const savedToken = await readToken();
      if (cancelled) return;

      if (!savedToken) {
        setState({ user: null, token: null, isLoading: false });
        return;
      }

      // Validate token by calling /api/auth/me
      tokenRef.current = savedToken;
      try {
        const base = `https://${process.env.EXPO_PUBLIC_DOMAIN}`;
        const resp = await fetch(`${base}/api/auth/me`, {
          headers: { Authorization: `Bearer ${savedToken}` },
        });
        if (!cancelled && resp.ok) {
          const user: AuthUser = await resp.json();
          if (!cancelled) {
            tokenRef.current = savedToken;
            setState({ user, token: savedToken, isLoading: false });
          }
        } else {
          if (!cancelled) {
            tokenRef.current = null;
            await deleteToken();
            setState({ user: null, token: null, isLoading: false });
          }
        }
      } catch {
        if (!cancelled) {
          // Network error — keep the token and assume logged in
          tokenRef.current = savedToken;
          setState({ user: null, token: savedToken, isLoading: false });
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const login = useCallback(async (token: string, user: AuthUser) => {
    tokenRef.current = token;
    await writeToken(token);
    setState({ user, token, isLoading: false });
  }, []);

  const logout = useCallback(async () => {
    tokenRef.current = null;
    await deleteToken();
    setState({ user: null, token: null, isLoading: false });
  }, []);

  return (
    <AuthContext.Provider value={{ ...state, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// ── Hook ────────────────────────────────────────────────────────────────────
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
