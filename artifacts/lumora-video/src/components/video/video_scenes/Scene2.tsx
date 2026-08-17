import { motion } from 'framer-motion';

import { IndexStamp, Kicker, LumoraMark, SceneShell, TypeLine } from './SceneShared';

export function Scene2() {
  return (
    <SceneShell variants={{
      initial: { opacity: 0, clipPath: 'circle(0% at 76% 42%)' },
      animate: { opacity: 1, clipPath: 'circle(100% at 76% 42%)', transition: { duration: .8, ease: [0.16, 1, 0.3, 1] } },
      exit: { opacity: 0, clipPath: 'circle(0% at 20% 56%)', transition: { duration: .62, ease: [0.7, 0, 0.84, 0] } },
    }} className="bg-[#eee9df]">
      <div className="absolute left-[7.2vw] top-[6.5vw]"><LumoraMark /></div>
      <IndexStamp value="02 / choose a stop" />
      <div className="absolute left-[7.2vw] top-[16vw] w-[29vw]">
        <Kicker>the starting point</Kicker>
        <TypeLine delay={.2}><h2 className="scene-title mt-[1.4vw]">Pin the<br /><em className="font-normal">feeling.</em></h2></TypeLine>
        <TypeLine delay={.45}><p className="scene-subtitle mt-[1.8vw] max-w-[20vw]">A location gives every memory a little gravity.</p></TypeLine>
      </div>
      <motion.div className="absolute left-[40vw] top-[7vw] h-[39vw] w-[51vw] overflow-hidden rounded-[.35vw]" style={{ background: '#dfe3d8', border: '1px solid rgba(32,37,56,.12)' }} initial={{ opacity: 0, scale: .92, rotate: 2 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} transition={{ delay: .16, duration: .9, ease: [0.16, 1, 0.3, 1] }}>
        <div className="absolute inset-0 opacity-40" style={{ backgroundImage: 'linear-gradient(32deg, transparent 48%, rgba(86,96,116,.23) 49%, transparent 50%), linear-gradient(118deg, transparent 48%, rgba(86,96,116,.15) 49%, transparent 50%), linear-gradient(7deg, transparent 58%, rgba(86,96,116,.12) 59%, transparent 60%)', backgroundSize: '14vw 12vw, 19vw 16vw, 24vw 18vw' }} />
        <div className="absolute inset-[3vw]" style={{ border: '1px solid rgba(32,37,56,.12)', borderRadius: '50% 44% 52% 47%' }} />
        <motion.svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: .4 }}>
          <motion.path d="M 11 80 C 27 68, 30 41, 49 56 S 72 48, 90 20" fill="none" stroke="#e97562" strokeWidth="0.55" strokeDasharray="2 2" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: .45, duration: 1.1, ease: 'easeOut' }} />
        </motion.svg>
        {[
          { left: '11%', top: '76%', label: 'home' },
          { left: '48%', top: '52%', label: 'the overlook' },
          { left: '89%', top: '17%', label: 'June 14' },
        ].map((point, index) => (
          <motion.div key={point.label} className="absolute" style={{ left: point.left, top: point.top }} initial={{ opacity: 0, scale: 0 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: .7 + index * .2, type: 'spring', stiffness: 420, damping: 24 }}>
            <span className="block h-[.8vw] w-[.8vw] min-h-[8px] min-w-[8px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[.2vw] border-[#eee9df] bg-[var(--color-coral)] shadow-[0_0_.8vw_rgba(233,117,98,.35)]" />
            <span className="absolute left-[.7vw] top-[-.5vw] whitespace-nowrap text-[clamp(9px,.8vw,16px)] font-semibold text-[var(--color-ink-soft)]">{point.label}</span>
          </motion.div>
        ))}
        <motion.div className="absolute bottom-[1.8vw] right-[2vw] rounded-full bg-[rgba(251,249,244,.76)] px-[.9vw] py-[.48vw] text-[clamp(9px,.75vw,15px)] text-[var(--color-ink-soft)]" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.05 }}>quiet coast · 43.7° N</motion.div>
      </motion.div>
    </SceneShell>
  );
}