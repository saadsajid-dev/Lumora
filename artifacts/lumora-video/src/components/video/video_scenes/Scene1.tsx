import { motion } from 'framer-motion';

import { IndexStamp, Kicker, LumoraMark, SceneShell, TypeLine, baseUrl } from './SceneShared';

export function Scene1() {
  return (
    <SceneShell className="bg-[var(--color-paper)]">
      <motion.div className="soft-orb left-[49vw] top-[-17vw] h-[43vw] w-[43vw]" style={{ background: 'rgba(247,196,184,.31)' }} animate={{ x: ['0vw', '1.4vw', '0vw'], y: ['0vw', '1vw', '0vw'] }} transition={{ repeat: Infinity, duration: 6, ease: 'easeInOut' }} />
      <motion.img
        className="photo absolute bottom-[-4vw] right-[7.3vw] h-[59vh] w-[35vw] rotate-[2deg] rounded-[.4vw] shadow-[0_2vw_5vw_rgba(32,37,56,.12)]"
        src={`${baseUrl}images/memory-hands.png`}
        alt=""
        initial={{ opacity: 0, scale: .86, rotate: 7 }}
        animate={{ opacity: .92, scale: 1, rotate: 2 }}
        transition={{ delay: .35, duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
      />
      <div className="absolute bottom-[7.3vw] left-[7.2vw] h-[24vw] w-[38vw] rounded-[.3vw]" style={{ background: 'rgba(251,249,244,.86)', border: '1px solid var(--color-line)', boxShadow: '0 1.3vw 3vw rgba(32,37,56,.09)' }}>
        <motion.div className="absolute left-[2.4vw] top-[2.2vw] h-[2px] w-[4vw]" style={{ background: 'var(--color-coral)' }} initial={{ scaleX: 0, transformOrigin: 'left' }} animate={{ scaleX: 1 }} transition={{ delay: .35, duration: .45 }} />
        <Kicker>01 / begin with a place</Kicker>
        <TypeLine delay={.5} className="mt-[1.6vw]">
          <h1 className="scene-title max-w-[33vw]" style={{ fontSize: 'clamp(34px,5.7vw,116px)' }}>Make a memory<br /><em className="font-normal text-[.84em]">stay somewhere.</em></h1>
        </TypeLine>
        <motion.div className="absolute bottom-[2vw] left-[2.4vw] flex items-center gap-[.6vw] text-[clamp(10px,.9vw,18px)] text-[var(--color-ink-soft)]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.05 }}>
          <span className="flex h-[1.55vw] w-[1.55vw] items-center justify-center rounded-full border border-[var(--color-coral)] text-[1.1vw] text-[var(--color-coral)]">+</span>
          <span>new memory</span>
        </motion.div>
      </div>
      <div className="absolute left-[7.2vw] top-[6.5vw]"><LumoraMark /></div>
      <IndexStamp value="a softer way to remember" />
      <motion.div className="absolute bottom-[7vw] right-[7.2vw] h-[.8vw] w-[.8vw] rounded-full" style={{ background: 'var(--color-coral)' }} animate={{ scale: [1, 1.5, 1], opacity: [.75, 1, .75] }} transition={{ repeat: Infinity, duration: 2.2 }} />
    </SceneShell>
  );
}