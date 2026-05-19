/**
 * Concept 1 — The Emblem
 * Circular coral ring + ✦ mark + LUMORA wordmark.
 * Warm, emotional, iconic. This is the direction being implemented.
 */
export default function Concept1Emblem() {
  return (
    <div style={{
      width: 390, height: 844,
      background: "linear-gradient(170deg, #07011A 0%, #0C0220 55%, #050011 100%)",
      display: "flex", flexDirection: "column",
      alignItems: "center", justifyContent: "center",
      fontFamily: "system-ui, -apple-system, sans-serif",
      position: "relative", overflow: "hidden",
    }}>
      {/* Film-grain overlay */}
      <div style={{
        position: "absolute", inset: 0, opacity: 0.04,
        backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
        backgroundSize: "200px 200px",
      }} />

      {/* Outer halo */}
      <div style={{
        position: "absolute",
        width: 380, height: 380, borderRadius: "50%",
        background: "radial-gradient(circle, rgba(232,72,85,0.08) 0%, transparent 70%)",
        top: "50%", left: "50%", transform: "translate(-50%, -50%)",
      }} />

      {/* Core glow bloom */}
      <div style={{
        position: "absolute",
        width: 200, height: 200, borderRadius: "50%",
        background: "radial-gradient(circle, rgba(232,72,85,0.22) 0%, transparent 70%)",
        top: "50%", left: "50%", transform: "translate(-50%, -50%)",
        boxShadow: "0 0 80px 20px rgba(232,72,85,0.12)",
      }} />

      {/* Particles */}
      {[
        [48, 185, 2], [340, 152, 1.5], [295, 290, 2.5],
        [88, 460, 1.5], [360, 440, 2], [32, 620, 1.5],
        [248, 580, 2], [160, 128, 1.5],
      ].map(([l, t, s], i) => (
        <div key={i} style={{
          position: "absolute", left: l, top: t,
          width: s, height: s, borderRadius: "50%",
          background: "#E84855", opacity: 0.35,
        }} />
      ))}

      {/* Logo group */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18, zIndex: 1 }}>
        {/* Ring */}
        <div style={{
          width: 88, height: 88, borderRadius: "50%",
          border: "0.8px solid rgba(232,72,85,0.42)",
          display: "flex", alignItems: "center", justifyContent: "center",
          boxShadow: "0 0 24px rgba(232,72,85,0.28), inset 0 0 12px rgba(232,72,85,0.06)",
        }}>
          <span style={{
            fontSize: 34, color: "#E84855", lineHeight: 1,
            filter: "drop-shadow(0 0 14px rgba(232,72,85,0.85))",
          }}>✦</span>
        </div>

        {/* Wordmark */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
          <span style={{
            fontSize: 24, fontWeight: 700, color: "rgba(255,255,255,0.93)",
            letterSpacing: 11, paddingLeft: 11,
          }}>LUMORA</span>
          <div style={{ width: 36, height: 0.6, background: "rgba(232,72,85,0.50)" }} />
        </div>

        {/* Tagline */}
        <span style={{
          fontSize: 11, color: "rgba(255,255,255,0.40)",
          letterSpacing: 2.8, marginTop: -4,
        }}>leave something behind</span>
      </div>

      {/* Label */}
      <div style={{
        position: "absolute", bottom: 32, left: "50%", transform: "translateX(-50%)",
        display: "flex", flexDirection: "column", alignItems: "center", gap: 6,
      }}>
        <div style={{ width: 28, height: 0.5, background: "rgba(232,72,85,0.4)" }} />
        <span style={{ fontSize: 9, color: "rgba(255,255,255,0.28)", letterSpacing: 3, fontWeight: 600 }}>
          CONCEPT 1 — THE EMBLEM
        </span>
        <span style={{ fontSize: 10, color: "rgba(232,72,85,0.55)", letterSpacing: 1.2 }}>
          ★ Implemented
        </span>
      </div>
    </div>
  );
}
