import './_group.css';

const stops = [
  { n: 1, name: 'The corner bookshop', blocks: ['note', 'photo'], done: true },
  { n: 2, name: 'Old bridge at sunset', blocks: ['voice'], done: true },
  { n: 3, name: 'Her favourite café', blocks: [], done: false },
];

export function DraftBuild() {
  return (
    <div style={{
      width: 390, height: 844, overflow: 'hidden', position: 'relative',
      background: '#0D0508',
      fontFamily: 'Inter, sans-serif',
    }}>
      {/* ── MAP HERO (top 48% of screen) ─────────────────────────────── */}
      <div style={{
        position: 'absolute', top: 0, left: 0, right: 0, height: 390,
        background: 'linear-gradient(180deg, #1a1020 0%, #241428 100%)',
        overflow: 'hidden',
      }}>
        {/* Stylized map grid */}
        <svg width="390" height="390" style={{ position: 'absolute', inset: 0, opacity: 0.18 }}>
          <defs>
            <pattern id="grid-d" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="0.5"/>
            </pattern>
          </defs>
          <rect width="390" height="390" fill="url(#grid-d)" />
          {/* Roads */}
          <path d="M 60 200 Q 150 160 230 200 Q 310 240 360 190" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2" strokeLinecap="round"/>
          <path d="M 0 280 Q 100 260 200 280 Q 280 295 390 270" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" strokeLinecap="round"/>
          <path d="M 190 0 Q 200 100 195 200 Q 192 300 200 390" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" strokeLinecap="round"/>
          {/* Park blob */}
          <ellipse cx="120" cy="300" rx="55" ry="35" fill="rgba(80,200,100,0.08)" stroke="rgba(80,200,100,0.15)" strokeWidth="0.5"/>
          {/* Water blob */}
          <ellipse cx="300" cy="120" rx="70" ry="40" fill="rgba(60,130,220,0.07)" stroke="rgba(60,130,220,0.12)" strokeWidth="0.5"/>
        </svg>

        {/* Route line */}
        <svg width="390" height="390" style={{ position: 'absolute', inset: 0 }}>
          <path d="M 140 180 Q 200 210 260 170 Q 290 152 310 240" fill="none" stroke="rgba(232,72,85,0.6)" strokeWidth="2" strokeDasharray="5 4" strokeLinecap="round"/>
        </svg>

        {/* Stop pins */}
        {[{cx:140, cy:180}, {cx:260, cy:170}, {cx:310, cy:240}].map((p, i) => (
          <div key={i} style={{
            position: 'absolute',
            left: p.cx - 14, top: p.cy - 30,
            display: 'flex', flexDirection: 'column', alignItems: 'center',
          }}>
            <div style={{
              width: 28, height: 28, borderRadius: 9,
              background: i < 2 ? '#E84855' : 'rgba(255,255,255,0.15)',
              border: i < 2 ? 'none' : '1.5px dashed rgba(255,255,255,0.3)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 11, fontWeight: 700, color: i < 2 ? '#fff' : 'rgba(255,255,255,0.4)',
              boxShadow: i < 2 ? '0 4px 12px rgba(232,72,85,0.45)' : 'none',
            }}>{i + 1}</div>
            <div style={{ width: 2, height: 8, background: i < 2 ? 'rgba(232,72,85,0.6)' : 'rgba(255,255,255,0.2)', borderRadius: 1 }} />
          </div>
        ))}

        {/* Map overlays */}
        <div style={{ position: 'absolute', top: 52, left: 20, right: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          {/* Status bar */}
          <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.45)', fontWeight: 500 }}>9:41</span>
          {/* Save pill */}
          <div style={{
            background: 'rgba(255,255,255,0.1)', backdropFilter: 'blur(8px)',
            borderRadius: 20, padding: '4px 10px',
            display: 'flex', alignItems: 'center', gap: 5,
          }}>
            <div style={{ width: 5, height: 5, borderRadius: '50%', background: '#4CAF50' }} />
            <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.6)', fontWeight: 500 }}>Saved</span>
          </div>
        </div>

        {/* Back + header */}
        <div style={{ position: 'absolute', top: 80, left: 0, right: 0, padding: '0 20px', display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 34, height: 34, borderRadius: 11, background: 'rgba(0,0,0,0.35)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="2" strokeLinecap="round"><path d="M19 12H5M12 5l-7 7 7 7"/></svg>
          </div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 600, color: 'rgba(255,255,255,0.9)' }}>Our last summer together</div>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.38)', marginTop: 1 }}>Draft · 3 stops · tap map to add</div>
          </div>
        </div>

        {/* Map fade to panel */}
        <div style={{
          position: 'absolute', bottom: 0, left: 0, right: 0, height: 100,
          background: 'linear-gradient(0deg, #0D0508 0%, transparent 100%)',
        }} />

        {/* Tap hint */}
        <div style={{
          position: 'absolute', bottom: 110, left: '50%', transform: 'translateX(-50%)',
          background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(10px)',
          borderRadius: 20, padding: '6px 14px',
          border: '1px solid rgba(255,255,255,0.12)',
        }}>
          <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.6)', fontWeight: 400 }}>tap the map to place a moment</span>
        </div>
      </div>

      {/* ── JOURNEY PANEL (scrollable, bottom) ────────────────────────── */}
      <div style={{
        position: 'absolute', top: 350, left: 0, right: 0, bottom: 0,
        display: 'flex', flexDirection: 'column',
        padding: '0 20px 0',
      }}>
        {/* Section header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.35)', fontWeight: 500, letterSpacing: 0.8 }}>JOURNEY</span>
          <span style={{ fontSize: 11, color: 'rgba(232,72,85,0.7)', fontWeight: 500 }}>+ add stop</span>
        </div>

        {/* Stop timeline */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1 }}>
          {stops.map((stop, i) => (
            <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'stretch', marginBottom: 4 }}>
              {/* Timeline spine */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 26, flexShrink: 0 }}>
                <div style={{
                  width: 26, height: 26, borderRadius: 8, flexShrink: 0,
                  background: stop.done ? '#E84855' : 'rgba(255,255,255,0.07)',
                  border: stop.done ? 'none' : '1.5px dashed rgba(255,255,255,0.2)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 11, fontWeight: 700, color: stop.done ? '#fff' : 'rgba(255,255,255,0.35)',
                }}>{stop.n}</div>
                {i < stops.length - 1 && (
                  <div style={{ width: 1.5, flex: 1, marginTop: 4, background: 'rgba(255,255,255,0.08)' }} />
                )}
              </div>

              {/* Stop card */}
              <div style={{
                flex: 1,
                background: 'rgba(255,255,255,0.04)',
                border: `1px solid ${stop.done ? 'rgba(232,72,85,0.15)' : 'rgba(255,255,255,0.07)'}`,
                borderRadius: 12, padding: '10px 13px',
                marginBottom: i < stops.length - 1 ? 6 : 0,
              }}>
                <div style={{ fontSize: 14, fontWeight: 500, color: stop.done ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.4)', marginBottom: 5 }}>
                  {stop.name}
                </div>
                {stop.blocks.length > 0 ? (
                  <div style={{ display: 'flex', gap: 5 }}>
                    {stop.blocks.map((b, j) => (
                      <div key={j} style={{
                        background: 'rgba(232,72,85,0.12)', borderRadius: 6, padding: '2px 8px',
                        fontSize: 10, color: 'rgba(232,72,85,0.7)', fontWeight: 500,
                      }}>
                        {b === 'note' ? '✦ note' : b === 'photo' ? '◆ photo' : '● voice'}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.22)', fontStyle: 'italic' }}>nothing left here yet…</div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* CTA */}
        <div style={{ paddingBottom: 32, paddingTop: 10 }}>
          <div style={{
            background: 'linear-gradient(135deg, #E84855, #d13d49)',
            borderRadius: 16, padding: '16px',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
            boxShadow: '0 8px 28px rgba(232,72,85,0.32)',
          }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>
            <span style={{ fontSize: 15, fontWeight: 600, color: '#fff' }}>Preview Journey</span>
          </div>
        </div>
      </div>

      {/* Home indicator */}
      <div style={{ position: 'absolute', bottom: 8, left: '50%', transform: 'translateX(-50%)', width: 120, height: 4, borderRadius: 2, background: 'rgba(255,255,255,0.18)' }} />
    </div>
  );
}
