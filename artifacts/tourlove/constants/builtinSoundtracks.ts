// ─── Built-in ambient soundtrack library ─────────────────────────────────────
//
// These are placeholder tracks (SoundHelix free audio) for the demo.
// Replace with licensed ambient tracks before production.
// Built-in tracks store their full URL in the DB directly — they bypass the
// object storage serving path. navigate.tsx detects this via URL prefix check.

export type BuiltinTrack = {
  id: string;
  label: string;
  emoji: string;
  description: string;
  url: string;
  /** Accent tint used for the card shimmer */
  tint: string;
};

export const BUILTIN_SOUNDTRACKS: BuiltinTrack[] = [
  {
    id: "emotional-piano",
    label: "Emotional Piano",
    emoji: "🎹",
    description: "Tender keys for heartfelt moments",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3",
    tint: "#F5C9A0",
  },
  {
    id: "nostalgic-guitar",
    label: "Nostalgic Guitar",
    emoji: "🎸",
    description: "Warm strings, gentle nostalgia",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3",
    tint: "#A8D8C8",
  },
  {
    id: "soft-cinematic",
    label: "Soft Cinematic",
    emoji: "🎞",
    description: "Sweeping tones, epic moments",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-9.mp3",
    tint: "#B8A8E8",
  },
  {
    id: "rain-ambience",
    label: "Rain Ambience",
    emoji: "🌧",
    description: "Soft rainfall for reflective moods",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-14.mp3",
    tint: "#A0BDD8",
  },
  {
    id: "sunset-drive",
    label: "Sunset Drive",
    emoji: "🌅",
    description: "Warm rhythm for golden hour",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-7.mp3",
    tint: "#F5B87A",
  },
  {
    id: "dreamy-ambient",
    label: "Dreamy Ambient",
    emoji: "🌙",
    description: "Ethereal tones, dreamy atmosphere",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-11.mp3",
    tint: "#C4A8E0",
  },
  {
    id: "soft-lofi",
    label: "Soft Lo-Fi",
    emoji: "🎵",
    description: "Laid-back beats for cozy moments",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-6.mp3",
    tint: "#A0D4B8",
  },
  {
    id: "warm-memory",
    label: "Warm Memory",
    emoji: "🕯",
    description: "Comforting melody, treasured moments",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3",
    tint: "#F0B8A0",
  },
];

/** Detect whether a stored soundtrackUrl is a built-in full URL vs an objectPath. */
export function isBuiltinUrl(url: string): boolean {
  return url.startsWith("http://") || url.startsWith("https://");
}
