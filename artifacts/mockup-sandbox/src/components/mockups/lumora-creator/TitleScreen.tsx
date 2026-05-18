import './_group.css';

export function TitleScreen() {
  return (
    <div style={{
      width: 390, height: 844, overflow: 'hidden', position: 'relative',
      background: 'linear-gradient(175deg, #160A0E 0%, #0D0508 40%, #080308 100%)',
      fontFamily: 'Inter, sans-serif',
      display: 'flex', flexDirection: 'column',
    }}>
      {/* Ambient coral glow — top */}
      <div style={{
        position: 'absolute', top: -80, left: '50%', transform: 'translateX(-50%)',
        width: 340, height: 260,
        background: 'radial-gradient(ellipse, rgba(232,72,85,0.18) 0%, transparent 70%)',
        pointerEvents: 'none',
      }} />

      {/* Status bar */}
      <div style={{ padding: '52px 24px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'relative', zIndex: 2 }}>
        <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)', fontWeight: 500, letterSpacing: 0.3 }}>9:41</span>
        <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
          <div style={{ width: 15, height: 8, borderRadius: 2, border: '1px solid rgba(255,255,255,0.35)', padding: '1px 1px 1px 1px', display: 'flex', alignItems: 'center' }}>
            <div style={{ width: '70%', height: '100%', background: 'rgba(255,255,255,0.45)', borderRadius: 1 }} />
          </div>
        </div>
      </div>

      {/* Back / header row */}
      <div style={{ padding: '18px 20px 0', display: 'flex', alignItems: 'center', gap: 10, position: 'relative', zIndex: 2 }}>
        <div style={{ width: 32, height: 32, borderRadius: 10, background: 'rgba(255,255,255,0.07)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2" strokeLinecap="round">
            <path d="M19 12H5M12 5l-7 7 7 7"/>
          </svg>
        </div>
        <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.38)', fontWeight: 400, letterSpacing: 0.5 }}>new memory</span>
      </div>

      {/* Main content — title area */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0 28px 40px', position: 'relative', zIndex: 2 }}>

        {/* Eyebrow */}
        <div style={{ marginBottom: 20, display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 18, height: 1, background: 'rgba(232,72,85,0.5)' }} />
          <span style={{ fontSize: 11, color: 'rgba(232,72,85,0.7)', fontWeight: 500, letterSpacing: 2, textTransform: 'uppercase' }}>craft a memory</span>
        </div>

        {/* Cinematic headline */}
        <h1 style={{
          fontFamily: 'Caveat, cursive',
          fontSize: 42, fontWeight: 600,
          color: 'rgba(255,255,255,0.92)',
          lineHeight: 1.15,
          margin: '0 0 10px',
          letterSpacing: -0.5,
        }}>
          What will they<br />remember this as?
        </h1>

        <p style={{ fontSize: 13.5, color: 'rgba(255,255,255,0.38)', lineHeight: 1.6, margin: '0 0 44px', fontWeight: 400 }}>
          Give this journey a name that will live<br />with them long after the last stop.
        </p>

        {/* Memory name field */}
        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)', fontWeight: 500, letterSpacing: 1.2, textTransform: 'uppercase', display: 'block', marginBottom: 10 }}>
            Memory name
          </label>
          <div style={{
            background: 'rgba(255,255,255,0.055)',
            border: '1px solid rgba(232,72,85,0.35)',
            borderRadius: 14,
            padding: '16px 18px',
            position: 'relative',
          }}>
            <span style={{ fontFamily: 'Caveat, cursive', fontSize: 24, color: 'rgba(255,255,255,0.88)', fontWeight: 400 }}>
              Our last summer together
            </span>
            <span style={{ position: 'absolute', right: 18, top: '50%', transform: 'translateY(-50%)', width: 2, height: 24, background: '#E84855', borderRadius: 1, animation: 'blink 1s infinite' }} />
          </div>
        </div>

        {/* Creator badge — integrated subtly */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 10,
          background: 'rgba(255,255,255,0.04)',
          border: '1px solid rgba(255,255,255,0.07)',
          borderRadius: 12, padding: '10px 14px',
          marginBottom: 40,
        }}>
          <div style={{
            width: 28, height: 28, borderRadius: 9,
            background: 'linear-gradient(135deg, #E84855, #FF9F1C)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 12, color: '#fff', fontWeight: 600,
          }}>M</div>
          <div>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)', fontWeight: 400 }}>from</div>
            <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.72)', fontWeight: 500, marginTop: 1 }}>Maya Chen</div>
          </div>
          <div style={{ marginLeft: 'auto' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="2">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
            </svg>
          </div>
        </div>

        {/* CTA */}
        <div style={{
          background: 'linear-gradient(135deg, #E84855, #d13d49)',
          borderRadius: 16, padding: '17px 24px',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
          boxShadow: '0 8px 32px rgba(232,72,85,0.35)',
        }}>
          <span style={{ fontSize: 16, fontWeight: 600, color: '#fff', letterSpacing: -0.2 }}>Begin placing moments</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="2.5" strokeLinecap="round">
            <path d="M5 12h14M12 5l7 7-7 7"/>
          </svg>
        </div>
      </div>

      {/* Bottom safe area indicator */}
      <div style={{ position: 'absolute', bottom: 8, left: '50%', transform: 'translateX(-50%)', width: 120, height: 4, borderRadius: 2, background: 'rgba(255,255,255,0.2)' }} />
    </div>
  );
}
