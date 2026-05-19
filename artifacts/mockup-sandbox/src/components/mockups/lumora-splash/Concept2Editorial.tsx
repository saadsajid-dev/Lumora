/**
 * Concept 2 — The Editorial Wordmark
 * Pure typographic treatment. "LUMORA" dominates.
 * Ultra-minimal, cold, luxury editorial.
 */
export default function Concept2Editorial() {
  return (
    <div style={{
      width: 390, height: 844,
      background: "linear-gradient(180deg, #03060F 0%, #060B18 60%, #020408 100%)",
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

      {/* Subtle cold ambient */}
      <div style={{
        position: "absolute",
        width: 300, height: 200, borderRadius: "50%",
        background: "radial-gradient(circle, rgba(100,120,220,0.07) 0%, transparent 70%)",
        top: "40%", left: "50%", transform: "translate(-50%, -50%)",
      }} />

      {/* Logo group */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", zIndex: 1 }}>
        {/* Top thin rule */}
        <div style={{ width: 64, height: 0.5, background: "rgba(255,255,255,0.18)", marginBottom: 28 }} />

        {/* ✦ accent mark */}
        <span style={{
          fontSize: 12, color: "rgba(232,72,85,0.70)",
          letterSpacing: 0, marginBottom: 18,
          filter: "drop-shadow(0 0 6px rgba(232,72,85,0.4))",
        }}>✦</span>

        {/* LUMORA — editorial */}
        <span style={{
          fontSize: 36, fontWeight: 800, color: "#FFFFFF",
          letterSpacing: 16, paddingLeft: 16, lineHeight: 1,
        }}>LUMORA</span>

        {/* Bottom thin rule with coral accent */}
        <div style={{
          width: 64, height: 0.5, marginTop: 28,
          background: "linear-gradient(90deg, transparent, rgba(232,72,85,0.6), transparent)",
        }} />

        {/* Tagline */}
        <span style={{
          fontSize: 10, color: "rgba(255,255,255,0.28)",
          letterSpacing: 4, marginTop: 22, fontWeight: 400,
        }}>leave something behind</span>
      </div>

      {/* Label */}
      <div style={{
        position: "absolute", bottom: 32, left: "50%", transform: "translateX(-50%)",
        display: "flex", flexDirection: "column", alignItems: "center", gap: 6,
      }}>
        <div style={{ width: 28, height: 0.5, background: "rgba(255,255,255,0.15)" }} />
        <span style={{ fontSize: 9, color: "rgba(255,255,255,0.25)", letterSpacing: 3, fontWeight: 600 }}>
          CONCEPT 2 — EDITORIAL
        </span>
      </div>
    </div>
  );
}
