/**
 * Concept 3 — The Handwritten Mark
 * Large Caveat-style handwritten "L" initial + LUMORA small caps below.
 * Intimate, emotional, human. Feels like a letter left behind.
 */
export default function Concept3Handwritten() {
  return (
    <div style={{
      width: 390, height: 844,
      background: "linear-gradient(155deg, #0A0115 0%, #100520 55%, #07020F 100%)",
      display: "flex", flexDirection: "column",
      alignItems: "center", justifyContent: "center",
      fontFamily: "system-ui, -apple-system, sans-serif",
      position: "relative", overflow: "hidden",
    }}>
      {/* Film-grain overlay */}
      <div style={{
        position: "absolute", inset: 0, opacity: 0.05,
        backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
        backgroundSize: "200px 200px",
      }} />

      {/* Warm violet bloom */}
      <div style={{
        position: "absolute",
        width: 260, height: 260, borderRadius: "50%",
        background: "radial-gradient(circle, rgba(160,80,200,0.10) 0%, transparent 70%)",
        top: "50%", left: "50%", transform: "translate(-50%, -50%)",
      }} />

      {/* Logo group */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0, zIndex: 1 }}>
        {/* Large handwritten-style initial */}
        <div style={{ position: "relative" }}>
          <span style={{
            fontSize: 130, fontWeight: 700, lineHeight: 1,
            background: "linear-gradient(160deg, rgba(255,255,255,0.92) 0%, rgba(232,72,85,0.70) 100%)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            backgroundClip: "text",
            fontFamily: "Georgia, 'Times New Roman', serif",
            fontStyle: "italic",
            letterSpacing: -4,
          }}>L</span>
          {/* Tiny ✦ floating off the L */}
          <span style={{
            position: "absolute", top: 18, right: -10,
            fontSize: 11, color: "rgba(232,72,85,0.75)",
            filter: "drop-shadow(0 0 4px rgba(232,72,85,0.6))",
          }}>✦</span>
        </div>

        {/* Thin separator */}
        <div style={{
          width: 48, height: 0.5, marginTop: 4, marginBottom: 20,
          background: "linear-gradient(90deg, transparent, rgba(232,72,85,0.45), transparent)",
        }} />

        {/* LUMORA small */}
        <span style={{
          fontSize: 14, fontWeight: 600, color: "rgba(255,255,255,0.65)",
          letterSpacing: 9, paddingLeft: 9,
        }}>LUMORA</span>

        {/* Tagline */}
        <span style={{
          fontSize: 10, color: "rgba(255,255,255,0.28)",
          letterSpacing: 2.5, marginTop: 14,
        }}>leave something behind</span>
      </div>

      {/* Label */}
      <div style={{
        position: "absolute", bottom: 32, left: "50%", transform: "translateX(-50%)",
        display: "flex", flexDirection: "column", alignItems: "center", gap: 6,
      }}>
        <div style={{ width: 28, height: 0.5, background: "rgba(160,80,200,0.3)" }} />
        <span style={{ fontSize: 9, color: "rgba(255,255,255,0.25)", letterSpacing: 3, fontWeight: 600 }}>
          CONCEPT 3 — HANDWRITTEN
        </span>
      </div>
    </div>
  );
}
