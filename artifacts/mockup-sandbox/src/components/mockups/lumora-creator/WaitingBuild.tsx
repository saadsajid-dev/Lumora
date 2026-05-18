import './_group.css';

const stops = [
  { n: 1, name: 'The corner bookshop', blocks: ['note', 'photo'], done: true },
  { n: 2, name: 'Old bridge at sunset', blocks: ['voice'], done: true },
  { n: 3, name: 'Her favourite café', blocks: ['note'], done: true },
];

export function WaitingBuild() {
  return (
    <div style={{
      width: 390, height: 844, overflow: 'hidden', position: 'relative',
      background: '#0D0508',
      fontFamily: 'Inter, sans-serif',
    }}>
      {/* ── MAP HERO ─────────────────────────────────────────────────── */}
      <div style={{
        position: 'absolute', top: 0, left: 0, right: 0, height: 370,
        background: 'linear-gradient(180deg, #18100a 0%, #201208 100%)',
        overflow: 'hidden',
      }}>
        {/* Amber tint over entire map */}
        <div style={{ position: 'absolute', inset: 0, background: 'rgba(255,159,28,0.05)', zIndex: 1 }} />

        {/* Stylized map grid — amber tinted */}
        <svg width="390" height="370" style={{ position: 'absolute', inset: 0, opacity: 0.16 }}>
          <defs>
            <pattern id="grid-w" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(255,200,80,0.7)" strokeWidth="0.5"/>
            </pattern>
          </defs>
          <rect width="390" height="370" fill="url(#grid-w)" />
          <path d="M 60 200 Q 150 160 230 200 Q 310 240 360 190" fill="none" stroke="rgba(255,200,80,0.55)" strokeWidth="2" strokeLinecap="round"/>
          <path d="M 0 280 Q 100 260 200 280 Q 280 295 390 270" fill="none" stroke="rgba(255,200,80,0.4)" strokeWidth="1.5" strokeLinecap="round"/>
          <path d="M 190 0 Q 200 100 195 200 Q 192 300 200 370" fill="none" stroke="rgba(255,200,80,0.35)" strokeWidth="1.5" strokeLinecap="round"/>
          <ellipse cx="120" cy="300" rx="55" ry="35" fill="rgba(80,200,100,0.06)"/>
          <ellipse cx="300" cy="120" rx="70" ry="40" fill="rgba(60,130,220,0.05)"/>
        </svg>

        {/* Route line — gold */}
        <svg width="390" height="370" style={{ position: 'absolute', inset: 0, zIndex: 2 }}>
          <path d="M 140 180 Q 200 210 260 170 Q 290 152 310 240" fill="none" stroke="rgba(255,159,28,0.65)" strokeWidth="2.5" strokeDasharray="5 4" strokeLinecap="round"/>
        </svg>

        {/* Stop pins — gold for released */}
        {[{cx:140, cy:180}, {cx:260, cy:170}, {cx:310, cy:240}].map((p, i) => (
          <div key={i} style={{
            position: 'absolute', left: p.cx - 14, top: p.cy - 30, zIndex: 3,
            display: 'flex', flexDirection: 'column', alignItems: 'center',
          }}>
            <div style={{
              width: 28, height: 28, borderRadius: 9,
              background: 'rgba(255,159,28,0.9)',
              boxShadow: '0 4px 14px rgba(255,159,28,0.45)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 11, fontWeight: 700, color: '#1A0A00',
            }}>{i + 1}</div>
            <div style={{ width: 2, height: 8, background: 'rgba(255,159,28,0.5)', borderRadius: 1 }} />
          </div>
        ))}

        {/* Status bar */}
        <div style={{ position: 'absolute', top: 52, left: 20, right: 20, zIndex: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 11, color: 'rgba(255,200,80,0.55)', fontWeight: 500 }}>9:41</span>
          {/* Edit count pill */}
          <div style={{
            background: 'rgba(255,159,28,0.12)', backdropFilter: 'blur(8px)',
            borderRadius: 20, padding: '4px 11px',
            border: '1px solid rgba(255,159,28,0.22)',
          }}>
            <span style={{ fontSize: 10, color: 'rgba(255,159,28,0.8)', fontWeight: 600 }}>2 of 3 edits used</span>
          </div>
        </div>

        {/* Back + header */}
        <div style={{ position: 'absolute', top: 80, left: 0, right: 0, padding: '0 20px', zIndex: 4, display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 34, height: 34, borderRadius: 11, background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,200,80,0.65)" strokeWidth="2" strokeLinecap="round"><path d="M19 12H5M12 5l-7 7 7 7"/></svg>
          </div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 600, color: 'rgba(255,220,130,0.92)' }}>Our last summer together</div>
            <div style={{ fontSize: 11, color: 'rgba(255,159,28,0.5)', marginTop: 1 }}>Waiting · 3 stops · live for 4 days</div>
          </div>
        </div>

        {/* Map fade */}
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 80, background: 'linear-gradient(0deg, #0D0508 0%, transparent 100%)' }} />

        {/* Amber glow top */}
        <div style={{ position: 'absolute', top: -60, left: '50%', transform: 'translateX(-50%)', width: 300, height: 200, background: 'radial-gradient(ellipse, rgba(255,159,28,0.14) 0%, transparent 70%)', zIndex: 0 }} />
      </div>

      {/* ── JOURNEY PANEL ────────────────────────────────────────────── */}
      <div style={{
        position: 'absolute', top: 330, left: 0, right: 0, bottom: 0,
        display: 'flex', flexDirection: 'column',
        padding: '0 20px 0',
      }}>
        {/* Section header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <span style={{ fontSize: 12, color: 'rgba(255,159,28,0.45)', fontWeight: 500, letterSpacing: 0.8 }}>JOURNEY · RELEASED</span>
          <span style={{ fontSize: 11, color: 'rgba(255,159,28,0.6)', fontWeight: 500 }}>+ add stop</span>
        </div>

        {/* Stop timeline — amber tones */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1 }}>
          {stops.map((stop, i) => (
            <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'stretch', marginBottom: 4 }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 26, flexShrink: 0 }}>
                <div style={{
                  width: 26, height: 26, borderRadius: 8, flexShrink: 0,
                  background: 'rgba(255,159,28,0.2)',
                  border: '1px solid rgba(255,159,28,0.4)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 11, fontWeight: 700, color: 'rgba(255,159,28,0.85)',
                }}>{stop.n}</div>
                {i < stops.length - 1 && <div style={{ width: 1.5, flex: 1, marginTop: 4, background: 'rgba(255,159,28,0.12)' }} />}
              </div>

              <div style={{
                flex: 1,
                background: 'rgba(255,159,28,0.04)',
                border: '1px solid rgba(255,159,28,0.12)',
                borderRadius: 12, padding: '10px 13px',
                marginBottom: i < stops.length - 1 ? 6 : 0,
              }}>
                <div style={{ fontSize: 14, fontWeight: 500, color: 'rgba(255,220,130,0.88)', marginBottom: 5 }}>{stop.name}</div>
                <div style={{ display: 'flex', gap: 5 }}>
                  {stop.blocks.map((b, j) => (
                    <div key={j} style={{
                      background: 'rgba(255,159,28,0.1)', borderRadius: 6, padding: '2px 8px',
                      fontSize: 10, color: 'rgba(255,159,28,0.65)', fontWeight: 500,
                    }}>
                      {b === 'note' ? '✦ note' : b === 'photo' ? '◆ photo' : '● voice'}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Re-preview banner */}
        <div style={{
          background: 'rgba(255,159,28,0.07)',
          border: '1px solid rgba(255,159,28,0.22)',
          borderRadius: 11, padding: '10px 13px',
          display: 'flex', alignItems: 'center', gap: 8,
          marginBottom: 10,
        }}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="rgba(255,159,28,0.75)" strokeWidth="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
          <span style={{ fontSize: 11.5, color: 'rgba(255,159,28,0.75)', lineHeight: 1.45, flex: 1 }}>Preview and re-approve before changes go live again.</span>
        </div>

        {/* CTA — gold */}
        <div style={{ paddingBottom: 32 }}>
          <div style={{
            background: 'linear-gradient(135deg, #FF9F1C, #e8870a)',
            borderRadius: 16, padding: '16px',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
            boxShadow: '0 8px 28px rgba(255,159,28,0.35)',
          }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(20,10,0,0.85)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>
            <span style={{ fontSize: 15, fontWeight: 600, color: '#1A0A00' }}>Preview to Re-approve</span>
          </div>
        </div>
      </div>

      {/* Home indicator */}
      <div style={{ position: 'absolute', bottom: 8, left: '50%', transform: 'translateX(-50%)', width: 120, height: 4, borderRadius: 2, background: 'rgba(255,200,80,0.2)' }} />
    </div>
  );
}
