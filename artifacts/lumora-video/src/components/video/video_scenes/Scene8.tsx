import { motion } from 'framer-motion';

import { Kicker, LumoraMark, SceneShell, TypeLine } from './SceneShared';

export function Scene8() {
  return (
    <SceneShell variants={{
      initial: { opacity: 0, clipPath: 'circle(0% at 50% 50%)' },
      animate: { opacity: 1, clipPath: 'circle(100% at 50% 50%)', transition: { duration: .9, ease: [0.16, 1, 0.3, 1] } },
      exit: { opacity: 0, scale: 1.08, clipPath: 'circle(0% at 50% 50%)', transition: { duration: .8, ease: [0.7, 0, 0.84, 0] } },
    }} className="bg-[var(--color-paper)]">
      <motion.div className="soft-orb left-[29vw] top-[13vw] h-[28vw] w-[28vw]" style={{ background: 'rgba(247,196,184,.47)' }} animate={{ scale: [1, 1.06, 1], x: ['0vw', '1.3vw', '0vw'] }} transition={{ repeat: Infinity, duration: 5.5, ease: 'easeInOut' }} />
      <motion.div className="soft-orb left-[46vw] top-[23vw] h-[10vw] w-[10vw]" style={{ background: 'rgba(216,163,93,.36)' }} animate={{ y: ['0vw', '-1.2vw', '0vw'] }} transition={{ repeat: Infinity, duration: 4.2, ease: 'easeInOut' }} />
      <div className="absolute left-[7.2vw] top-[6.5vw]"><LumoraMark /></div>
      <div className="absolute left-[7.2vw] top-[17vw]">
        <Kicker>lumora</Kicker>
        <TypeLine delay={.22}><h2 className="scene-title mt-[1.2vw] max-w-[53vw]">Keep the feeling<br /><em className="font-normal">close to where it happened.</em></h2></TypeLine>
        <TypeLine delay={.57}><p className="scene-subtitle mt-[2vw] max-w-[23vw]">Memories, with a place to return to.</p></TypeLine>
      </div>
      <motion.div className="absolute bottom-[7vw] right-[7.2vw] flex items-center gap-[.7vw]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.05 }}>
        <span className="h-[.55vw] w-[.55vw] rounded-full" style={{ background: 'var(--color-coral)' }} />
        <span className="text-[clamp(9px,.72vw,14px)] text-[var(--color-ink-soft)]">a softer way to remember</span>
      </motion.div>
      <motion.div className="absolute bottom-[7vw] left-[7.2vw] mono-label text-[var(--color-ink-soft)]" animate={{ opacity: [.45, .8, .45] }} transition={{ repeat: Infinity, duration: 2.5 }}>made to be revisited</motion.div>
    </SceneShell>
  );
}