import { motion } from 'framer-motion';

import { IndexStamp, Kicker, LumoraMark, SceneShell, TypeLine } from './SceneShared';

export function Scene5() {
  return (
    <SceneShell variants={{
      initial: { opacity: 0, clipPath: 'inset(50% 0 50% 0)' },
      animate: { opacity: 1, clipPath: 'inset(0% 0 0% 0%)', transition: { duration: .72, ease: [0.16, 1, 0.3, 1] } },
      exit: { opacity: 0, clipPath: 'inset(50% 0 50% 0%)', transition: { duration: .6, ease: [0.7, 0, 0.84, 0] } },
    }} className="bg-[var(--color-ink)]">
      <div className="absolute left-[7.2vw] top-[6.5vw]"><LumoraMark light /></div>
      <IndexStamp value="05 / pass it on" light />
      <motion.div className="absolute right-[-8vw] top-[-15vw] h-[52vw] w-[52vw] rounded-full" style={{ border: '1px solid rgba(247,196,184,.19)' }} animate={{ rotate: [0, 12, 0], scale: [1, 1.04, 1] }} transition={{ repeat: Infinity, duration: 7, ease: 'easeInOut' }} />
      <div className="absolute left-[7.2vw] top-[16vw] w-[29vw]" style={{ color: 'var(--color-cloud)' }}>
        <Kicker light>the hand-off</Kicker>
        <TypeLine delay={.18}><h2 className="scene-title mt-[1.4vw]">Some things<br /><em className="font-normal" style={{ color: 'var(--color-coral-soft)' }}>want to travel.</em></h2></TypeLine>
        <TypeLine delay={.43}><p className="scene-subtitle mt-[1.8vw] max-w-[19vw]" style={{ color: 'rgba(251,249,244,.62)' }}>One small code opens the whole path.</p></TypeLine>
      </div>
      <motion.div className="ui-card absolute right-[7.2vw] top-[12vw] h-[26vw] w-[38vw] rounded-[.35vw] p-[2vw]" style={{ background: 'rgba(251,249,244,.97)' }} initial={{ opacity: 0, x: '4vw', rotate: -2 }} animate={{ opacity: 1, x: 0, rotate: 1.5 }} transition={{ delay: .22, duration: .86, ease: [0.16, 1, 0.3, 1] }}>
        <div className="flex items-center justify-between"><div className="text-[clamp(9px,.7vw,14px)] text-[var(--color-ink-soft)]">received from Mara · 8:41 pm</div><span className="h-[.6vw] w-[.6vw] rounded-full" style={{ background: 'var(--color-coral)' }} /></div>
        <h3 className="display mt-[3.3vw] text-[clamp(32px,4vw,80px)] leading-[.8]">A little<br />piece of here.</h3>
        <div className="absolute bottom-[2vw] left-[2vw] right-[2vw] flex items-end justify-between border-t border-[var(--color-line)] pt-[1.2vw]">
          <div><div className="mono-label text-[var(--color-ink-soft)]">paste share code</div><div className="mt-[.35vw] font-mono text-[clamp(15px,1.55vw,31px)] tracking-[.13em]">LUMORA—7C4N</div></div>
          <motion.div className="flex h-[2.8vw] w-[2.8vw] items-center justify-center rounded-full" style={{ background: 'var(--color-coral)', color: 'var(--color-ink)' }} animate={{ scale: [1, 1.08, 1] }} transition={{ repeat: Infinity, duration: 1.8 }}><span className="text-[1.3vw]">↗</span></motion.div>
        </div>
      </motion.div>
    </SceneShell>
  );
}