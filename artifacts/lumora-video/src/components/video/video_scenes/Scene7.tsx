import { motion } from 'framer-motion';

import { IndexStamp, Kicker, LumoraMark, SceneShell, TypeLine, baseUrl } from './SceneShared';

export function Scene7() {
  return (
    <SceneShell variants={{
      initial: { opacity: 0, clipPath: 'polygon(50% 0%, 50% 0%, 50% 100%, 50% 100%)' },
      animate: { opacity: 1, clipPath: 'polygon(0% 0%,100% 0%,100% 100%,0% 100%)', transition: { duration: .85, ease: [0.16, 1, 0.3, 1] } },
      exit: { opacity: 0, clipPath: 'polygon(50% 0%,50% 0%,50% 100%,50% 100%)', transition: { duration: .72, ease: [0.7, 0, 0.84, 0] } },
    }} className="bg-[var(--color-ink)]">
      <motion.img className="photo absolute inset-0 h-full w-full opacity-45" src={`${baseUrl}images/coastal-window.png`} alt="" initial={{ scale: 1.12 }} animate={{ scale: 1.04 }} transition={{ duration: 5, ease: 'linear' }} />
      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(32,37,56,.94)_4%,rgba(32,37,56,.56)_52%,rgba(32,37,56,.2))]" />
      <motion.div className="absolute right-[-7vw] top-[-13vw] h-[49vw] w-[49vw] rounded-full" style={{ border: '1px solid rgba(251,249,244,.22)' }} animate={{ rotate: [0, -14, 0], scale: [1, 1.04, 1] }} transition={{ repeat: Infinity, duration: 8, ease: 'easeInOut' }} />
      <div className="absolute left-[7.2vw] top-[6.5vw]"><LumoraMark light /></div>
      <IndexStamp value="07 / immersive mode" light />
      <div className="absolute left-[7.2vw] top-[16vw] w-[38vw]" style={{ color: 'var(--color-cloud)' }}>
        <Kicker light>put the map away</Kicker>
        <TypeLine delay={.16}><h2 className="scene-title mt-[1.4vw]">Now you’re<br /><em className="font-normal" style={{ color: 'var(--color-coral-soft)' }}>inside it.</em></h2></TypeLine>
        <TypeLine delay={.46}><p className="scene-subtitle mt-[1.9vw] max-w-[22vw]" style={{ color: 'rgba(251,249,244,.67)' }}>A wider window. The same coordinates. A feeling you can step back into.</p></TypeLine>
      </div>
      <motion.div className="absolute bottom-[8vw] left-[7.2vw] flex items-center gap-[.8vw]" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .9, duration: .5 }}>
        <span className="flex h-[2.4vw] w-[2.4vw] items-center justify-center rounded-full border border-[rgba(251,249,244,.4)] text-[var(--color-coral-soft)]">◌</span>
        <span className="text-[clamp(9px,.76vw,15px)]" style={{ color: 'rgba(251,249,244,.75)' }}>immersive memory · June 14</span>
      </motion.div>
    </SceneShell>
  );
}