import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Audio } from "expo-av";

// ── Volume constants ──────────────────────────────────────────────────────────
const BASE_VOL = 0.38;   // Subtle cinema background — present but never intrusive
const DUCK_VOL = 0.06;   // Barely audible during voice/video playback
const FADE_STEP = 50;    // ms between volume steps (20 fps fade)

// ── Context interface ─────────────────────────────────────────────────────────
interface SoundtrackContextValue {
  isLoaded: boolean;
  isMuted: boolean;
  setSoundtrackUrl: (url: string | null, startMs?: number | null, endMs?: number | null) => void;
  toggleMute: () => void;
  duck: () => void;
  unduck: () => void;
}

const SoundtrackContext = createContext<SoundtrackContextValue>({
  isLoaded: false,
  isMuted: false,
  setSoundtrackUrl: () => {},
  toggleMute: () => {},
  duck: () => {},
  unduck: () => {},
});

// ── Provider ──────────────────────────────────────────────────────────────────
export function SoundtrackProvider({ children }: { children: React.ReactNode }) {
  const [isLoaded, setIsLoaded] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const soundRef    = useRef<Audio.Sound | null>(null);
  const currentVol  = useRef(0);
  const isMutedRef  = useRef(false);
  const isDucked    = useRef(false);
  const fadeTimer   = useRef<ReturnType<typeof setInterval> | null>(null);
  const mounted     = useRef(true);
  const clipStartMs = useRef<number | null>(null);
  const clipEndMs   = useRef<number | null>(null);

  function clearFade() {
    if (fadeTimer.current) { clearInterval(fadeTimer.current); fadeTimer.current = null; }
  }

  // Smooth volume transition — captures soundRef at call time.
  function fadeTo(target: number, ms: number) {
    clearFade();
    const sound = soundRef.current;
    if (!sound) return;

    const start = currentVol.current;
    const delta = target - start;
    if (Math.abs(delta) < 0.005) {
      currentVol.current = target;
      sound.setVolumeAsync(target).catch(() => {});
      return;
    }

    const steps = Math.max(1, Math.round(ms / FADE_STEP));
    let step = 0;

    fadeTimer.current = setInterval(() => {
      if (!mounted.current) { clearFade(); return; }
      if (soundRef.current !== sound) { clearFade(); return; }
      step++;
      const vol = Math.max(0, Math.min(1, start + delta * (step / steps)));
      currentVol.current = vol;
      sound.setVolumeAsync(vol).catch(() => {});
      if (step >= steps) clearFade();
    }, FADE_STEP);
  }

  // ── Load / unload ──────────────────────────────────────────────────────────
  const setSoundtrackUrl = useCallback((
    url: string | null,
    startMs?: number | null,
    endMs?: number | null,
  ) => {
    clearFade();

    // Immediately release any previous sound
    const old = soundRef.current;
    soundRef.current = null;
    currentVol.current = 0;
    isDucked.current = false;
    clipStartMs.current = startMs ?? null;
    clipEndMs.current = endMs ?? null;
    setIsLoaded(false);
    old?.unloadAsync().catch(() => {});

    if (!url) return;

    (async () => {
      try {
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: false,
          playsInSilentModeIOS: true,
        });

        const hasClip = (startMs ?? 0) > 0 || (endMs ?? 0) > 0;

        const { sound } = await Audio.Sound.createAsync(
          { uri: url },
          {
            shouldPlay: !isMutedRef.current,
            // For clipped tracks we manage looping manually via status updates.
            isLooping: !hasClip,
            volume: 0,
            positionMillis: startMs ?? 0,
          }
        );

        if (!mounted.current) { sound.unloadAsync().catch(() => {}); return; }

        // Clip looping: when endMs is set, seek back to startMs when reached.
        if (hasClip) {
          sound.setOnPlaybackStatusUpdate((status) => {
            if (!status.isLoaded) return;
            const end = clipEndMs.current;
            const start = clipStartMs.current ?? 0;
            if (end && status.positionMillis >= end - 100) {
              sound.setPositionAsync(start).catch(() => {});
            }
          });
        }

        soundRef.current = sound;
        currentVol.current = 0;
        setIsLoaded(true);

        if (!isMutedRef.current) {
          fadeTo(BASE_VOL, 2200); // 2.2 s cinematic fade-in
        }
      } catch (e) {
        console.error("[Soundtrack] load error:", e);
      }
    })();
  }, []);

  // ── Mute / unmute ──────────────────────────────────────────────────────────
  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      isMutedRef.current = next;
      if (next) {
        fadeTo(0, 600);
        soundRef.current?.pauseAsync().catch(() => {});
      } else {
        soundRef.current?.playAsync().catch(() => {});
        fadeTo(isDucked.current ? DUCK_VOL : BASE_VOL, 800);
      }
      return next;
    });
  }, []);

  // ── Duck (lower volume while voice/video plays) ───────────────────────────
  const duck = useCallback(() => {
    if (isDucked.current) return;
    isDucked.current = true;
    if (!isMutedRef.current) fadeTo(DUCK_VOL, 400);
  }, []);

  // ── Unduck (restore volume after voice/video ends) ────────────────────────
  const unduck = useCallback(() => {
    if (!isDucked.current) return;
    isDucked.current = false;
    if (!isMutedRef.current) fadeTo(BASE_VOL, 1400); // slow restore for emotional feel
  }, []);

  // ── Cleanup on unmount ────────────────────────────────────────────────────
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearFade();
      soundRef.current?.unloadAsync().catch(() => {});
    };
  }, []);

  return (
    <SoundtrackContext.Provider
      value={{ isLoaded, isMuted, setSoundtrackUrl, toggleMute, duck, unduck }}
    >
      {children}
    </SoundtrackContext.Provider>
  );
}

export function useSoundtrack() {
  return useContext(SoundtrackContext);
}
