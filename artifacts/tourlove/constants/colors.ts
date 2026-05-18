// ── Sender identity palettes ──────────────────────────────────────────────────
// Each sender is deterministically mapped to one of these atmospheric palettes
// based on their name. Same sender → same palette everywhere in the app.
//
// Design system: dark surface + muted accent glow + lighter readable initials.
// Never lifecycle colours — received journeys represent a PERSON, not a state.

export type SenderPalette = {
  surface: string;    // avatar background
  accent: string;     // tonal colour for glow ring and icon
  border: string;     // rgba border with subtle glow
  text: string;       // initials — lighter than accent for clear contrast
  shadow: string;     // ambient glow under the avatar
};

export const SENDER_PALETTES: SenderPalette[] = [
  // ember rose
  { surface: "#1E0E0E", accent: "#C4736B", border: "rgba(196,115,107,0.28)", text: "#F0A49D", shadow: "rgba(196,115,107,0.20)" },
  // dusty coral
  { surface: "#1C100D", accent: "#B8705A", border: "rgba(184,112,90,0.28)", text: "#E8967F", shadow: "rgba(184,112,90,0.20)" },
  // warm amber
  { surface: "#1A1208", accent: "#B8904A", border: "rgba(184,144,74,0.28)", text: "#E8C080", shadow: "rgba(184,144,74,0.20)" },
  // muted violet
  { surface: "#110E1C", accent: "#8A72B4", border: "rgba(138,114,180,0.28)", text: "#BBA8E0", shadow: "rgba(138,114,180,0.20)" },
  // fog blue
  { surface: "#0C1018", accent: "#5B82A8", border: "rgba(91,130,168,0.28)", text: "#97C0DE", shadow: "rgba(91,130,168,0.20)" },
  // deep teal
  { surface: "#081814", accent: "#3D8C80", border: "rgba(61,140,128,0.28)", text: "#72C2B4", shadow: "rgba(61,140,128,0.20)" },
  // dusty rose
  { surface: "#1A0E14", accent: "#A85878", border: "rgba(168,88,120,0.28)", text: "#D898B4", shadow: "rgba(168,88,120,0.20)" },
  // smoke sage
  { surface: "#0E1410", accent: "#5E8A6A", border: "rgba(94,138,106,0.28)", text: "#98C4A4", shadow: "rgba(94,138,106,0.20)" },
];

/** Returns a stable palette for a given sender name (deterministic, never random). */
export function getSenderPalette(name: string): SenderPalette {
  let hash = 5381;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 33) ^ name.charCodeAt(i);
    hash = hash >>> 0; // keep unsigned 32-bit
  }
  return SENDER_PALETTES[hash % SENDER_PALETTES.length];
}

// ─────────────────────────────────────────────────────────────────────────────

const colors = {
  light: {
    text: "#1C1C1E",
    tint: "#E84855",

    background: "#FFF9F8",
    foreground: "#1C1C1E",

    card: "#FFFFFF",
    cardForeground: "#1C1C1E",

    primary: "#E84855",
    primaryForeground: "#FFFFFF",

    secondary: "#FFF0EE",
    secondaryForeground: "#E84855",

    muted: "#F5EDED",
    mutedForeground: "#8E8E93",

    accent: "#FF9F1C",
    accentForeground: "#FFFFFF",

    destructive: "#FF3B30",
    destructiveForeground: "#FFFFFF",

    border: "#F0E0DE",
    input: "#F0E0DE",

    success: "#34C759",
    successForeground: "#FFFFFF",
  },

  radius: 16,
};

export default colors;
