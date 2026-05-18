import './_group.css';

const stops = [
  { n: 1, name: 'The corner bookshop', blocks: ['note', 'photo'] },
  { n: 2, name: 'Old bridge at sunset', blocks: ['voice'] },
  { n: 3, name: 'Her favourite café', blocks: ['note'] },
];

export function BegunArchive() {
  return (
    <div style={{
      width: 390, height: 844, overflow: 'hidden', position: 'relative',
      background: 'linear-gradient(180deg, #060208 0%, #050108 100%)',
      fontFamily: 'Inter, sans-serif',
    }}>
      {/* Deep violet ambient glow — center */}
      <div style={{
        position: 'absolute', top: 100, left: '50%', transform: 'translateX(-50%)',
        width: 360, height: 360,
        background: 'radial-gradient(ellipse, rgba(90,40,120,0.18) 0%, transparent 70%)',
        pointerEvents: 'none',
      }} />

      {/* ── MAP — muted, desaturated ─────────────────────────────────── */}
      <div style={{
        position: 'absolute', top: 0, left: 0, right: 0, height: 300,
        background: '#0A0610',
        overflow: 'hidden',
        opacity: 0.7,
      }}>
        <svg width="390" height="300" style={{ position: 'absolute', inset: 0, opacity: 0.1 }}>
          <defs>
            <pattern id="grid-b" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(180,150,220,0.5)" strokeWidth="0.5"/>
            </pattern>
          </defs>
          <rect width="390" height="300" fill="url(#grid-b)" />
          <path d="M 60 160 Q 150 130 230 160 Q 310 190 360 150" fill="none" stroke="rgba(180,150,220,0.5)" strokeWidth="1.5" strokeLinecap="round"/>
          <path d="M 0 220 Q 100 205 200 220 Q 280 232 390 215" fill="none" stroke="rgba(180,150,220,0.35)" strokeWidth="1" strokeLinecap="round"/>
          <ellipse cx="120" cy="240" rx="55" ry="35" fill="rgba(60,80,60,0.08)"/>
        </svg>

        {/* Sealed route — faint dashed */}
        <svg width="390" height="300" style={{ position: 'absolute', inset: 0 }}>
          <path d="M 140 140 Q 200 165 260 135 Q 290 120 310 192" fill="none" stroke="rgba(150,100,200,0.3)" strokeWidth="1.5" strokeDasharray="4 5" strokeLinecap="round"/>
        </svg>

        {/* Stop pins — muted violet */}
        {[{cx:140, cy:140}, {cx:260, cy:135}, {cx:310, cy:192}].map((p, i) => (
          <div key={i} style={{
            position: 'absolute', left: p.cx - 13, top: p.cy - 26,
            display: 'flex', flexDirection: 'column', alignItems: 'center',
          }}>
            <div style={{
              width: 26, height: 26, borderRadius: 8,
              background: 'rgba(120,80,160,0.25)',
              border: '1px solid rgba(150,100,200,0.3)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 11, fontWeight: 700, color: 'rgba(180,140,220,0.55)',
            }}>{i + 1}</div>
            <div style={{ width: 1.5, height: 7, background: 'rgba(150,100,200,0.25)', borderRadius: 1 }} />
          </div>
        ))}

        {/* Map fade */}
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 80, background: 'linear-gradient(0deg, #060208 0%, transparent 100%)' }} />
      </div>

      {/* ── SEALED HEADER ──────────────────────────────────────────────── */}
      <div style={{ position: 'absolute', top: 52, left: 20, right: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 11, color: 'rgba(180,140,220,0.3)', fontWeight: 500 }}>9:41</span>
        {/* Sealed badge */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 5,
          background: 'rgba(120,80,160,0.12)',
          border: '1px solid rgba(150,100,200,0.22)',
          borderRadius: 20, padding: '4px 10px',
        }}>
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="rgba(180,140,220,0.55)" strokeWidth="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          <span style={{ fontSize: 10, color: 'rgba(180,140,220,0.55)', fontWeight: 600, letterSpacing: 0.5 }}>SEALED</span>
        </div>
      </div>

      {/* Back + title */}
      <div style={{ position: 'absolute', top: 80, left: 0, right: 0, padding: '0 20px', display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ width: 34, height: 34, borderRadius: 11, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(180,140,220,0.4)" strokeWidth="2" strokeLinecap="round"><path d="M19 12H5M12 5l-7 7 7 7"/></svg>
        </div>
        <div>
          <div style={{ fontSize: 16, fontWeight: 600, color: 'rgba(200,170,240,0.75)' }}>Our last summer together</div>
          <div style={{ fontSize: 11, color: 'rgba(150,100,200,0.4)', marginTop: 1 }}>Experienced · 3 stops · June 2025</div>
        </div>
      </div>

      {/* ── BODY PANEL ─────────────────────────────────────────────────── */}
      <div style={{
        position: 'absolute', top: 285, left: 0, right: 0, bottom: 0,
        display: 'flex', flexDirection: 'column',
        padding: '0 20px',
      }}>
        {/* Emotional caption */}
        <div style={{
          background: 'rgba(120,80,160,0.07)',
          border: '1px solid rgba(150,100,200,0.14)',
          borderRadius: 12, padding: '11px 14px',
          marginBottom: 16,
        }}>
          <p style={{ margin: 0, fontSize: 12.5, color: 'rgba(180,140,220,0.55)', lineHeight: 1.55, fontStyle: 'italic', fontFamily: 'Caveat, cursive', fontSize: 16 }}>
            "This memory is now living in someone else's world."
          </p>
        </div>

        {/* Section header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <span style={{ fontSize: 12, color: 'rgba(150,100,200,0.4)', fontWeight: 500, letterSpacing: 0.8 }}>THE JOURNEY</span>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="rgba(150,100,200,0.35)" strokeWidth="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
        </div>

        {/* Stop list — read-only */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
          {stops.map((stop, i) => (
            <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'stretch', marginBottom: 6 }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 26, flexShrink: 0 }}>
                <div style={{
                  width: 26, height: 26, borderRadius: 8,
                  background: 'rgba(120,80,160,0.12)',
                  border: '1px solid rgba(150,100,200,0.2)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 11, fontWeight: 600, color: 'rgba(180,140,220,0.45)',
                }}>{stop.n}</div>
                {i < stops.length - 1 && <div style={{ width: 1.5, flex: 1, marginTop: 4, background: 'rgba(150,100,200,0.1)' }} />}
              </div>

              <div style={{
                flex: 1,
                background: 'rgba(120,80,160,0.05)',
                border: '1px solid rgba(150,100,200,0.1)',
                borderRadius: 12, padding: '10px 13px',
              }}>
                <div style={{ fontSize: 14, fontWeight: 400, color: 'rgba(200,170,240,0.65)', marginBottom: 5 }}>{stop.name}</div>
                <div style={{ display: 'flex', gap: 5 }}>
                  {stop.blocks.map((b, j) => (
                    <div key={j} style={{
                      background: 'rgba(120,80,160,0.1)', borderRadius: 6, padding: '2px 8px',
                      fontSize: 10, color: 'rgba(150,100,200,0.5)', fontWeight: 500,
                    }}>
                      {b === 'note' ? '✦ note' : b === 'photo' ? '◆ photo' : '● voice'}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Lock notice */}
        <div style={{ marginTop: 4, marginBottom: 10, textAlign: 'center' }}>
          <span style={{ fontSize: 11, color: 'rgba(150,100,200,0.35)', fontStyle: 'italic' }}>This memory can no longer be edited</span>
        </div>

        {/* CTAs — ghost */}
        <div style={{ display: 'flex', gap: 10, paddingBottom: 36 }}>
          <div style={{
            flex: 1, borderRadius: 14, padding: '13px',
            border: '1px solid rgba(150,100,200,0.25)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7,
            background: 'rgba(120,80,160,0.07)',
          }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(180,140,220,0.5)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>
            <span style={{ fontSize: 13, fontWeight: 500, color: 'rgba(180,140,220,0.5)' }}>Replay</span>
          </div>
          <div style={{
            flex: 1.4, borderRadius: 14, padding: '13px',
            border: '1px solid rgba(150,100,200,0.2)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7,
            background: 'rgba(120,80,160,0.06)',
          }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(180,140,220,0.45)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
            <span style={{ fontSize: 13, fontWeight: 500, color: 'rgba(180,140,220,0.45)' }}>Export Memoir</span>
          </div>
        </div>
      </div>

      {/* Home indicator */}
      <div style={{ position: 'absolute', bottom: 8, left: '50%', transform: 'translateX(-50%)', width: 120, height: 4, borderRadius: 2, background: 'rgba(150,100,200,0.15)' }} />
    </div>
  );
}
