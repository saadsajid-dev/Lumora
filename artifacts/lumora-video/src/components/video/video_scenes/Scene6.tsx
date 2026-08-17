import { motion } from 'framer-motion';

import { IndexStamp, Kicker, LumoraMark, SceneShell, TypeLine } from './SceneShared';

export function Scene6() {
  return (
    <SceneShell className="bg-[#eee9df]">
      <div className="absolute left-[7.2vw] top-[6.5vw]"><LumoraMark /></div>
      <IndexStamp value="06 / relive it" />
      <div className="absolute left-[7.2vw] top-[15.5vw] w-[25vw]">
        <Kicker>when it arrives</Kicker>
        <TypeLine delay={.16}><h2 className="scene-title mt-[1.4vw]">The place<br /><em className="font-normal">remembers you.</em></h2></TypeLine>
      </div>
      <motion.div className="absolute right-[7.2vw] top-[8vw] h-[35vw] w-[43vw] rounded-[.45vw] border border-[rgba(32,37,56,.16)] bg-[var(--color-cloud)] p-[1.4vw] shadow-[0_1.5vw_4vw_rgba(32,37,56,.1)]" initial={{ opacity: 0, y: '2vw', scale: .95 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: .2, duration: .9, ease: [0.16, 1, 0.3, 1] }}>
        <div className="flex items-center justify-between"><span className="text-[clamp(9px,.7vw,14px)] text-[var(--color-ink-soft)]">a journey from Mara</span><span className="mono-label text-[var(--color-moss)]">normal mode</span></div>
        <div className="relative mt-[1.2vw] h-[22vw] overflow-hidden rounded-[.25vw]" style={{ background: '#d9ded4' }}>
          <div className="absolute inset-0 opacity-45" style={{ backgroundImage: 'linear-gradient(24deg,transparent 48%,rgba(86,96,116,.24) 49%,transparent 50%),linear-gradient(136deg,transparent 48%,rgba(86,96,116,.15) 49%,transparent 50%)', backgroundSize: '12vw 10vw,18vw 14vw' }} />
          <motion.svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none"><motion.path d="M 16 81 C 26 64, 34 71, 41 54 S 59 42, 67 57 S 79 49, 88 18" fill="none" stroke="#e97562" strokeWidth=".75" strokeDasharray="1.5 1.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: .52, duration: 1.2 }} /></motion.svg>
          <motion.div className="absolute left-[40%] top-[48%] h-[1.4vw] w-[1.4vw] rounded-full border-[.3vw] border-[#d9ded4] bg-[var(--color-coral)] shadow-[0_0_0_.4vw_rgba(233,117,98,.16)]" initial={{ scale: 0 }} animate={{ scale: [0, 1, 1.12, 1] }} transition={{ delay: .75, duration: .65 }} />
          <motion.div className="absolute bottom-[1.1vw] left-[1.1vw] rounded-[.2vw] bg-[rgba(251,249,244,.85)] px-[.9vw] py-[.65vw]" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.05 }}><div className="text-[clamp(9px,.7vw,14px)] font-semibold">the overlook</div><div className="text-[clamp(8px,.6vw,12px)] text-[var(--color-ink-soft)]">your saved note is here</div></motion.div>
        </div>
        <div className="mt-[1vw] flex items-center gap-[.8vw]"><div className="h-[2.5vw] w-[2.5vw] rounded-[.2vw]" style={{ background: 'linear-gradient(135deg,var(--color-coral-soft),var(--color-amber))' }} /><div><div className="text-[clamp(9px,.7vw,14px)] font-semibold">“We stood right here.”</div><div className="text-[clamp(8px,.6vw,12px)] text-[var(--color-ink-soft)]">tap into the memory</div></div></div>
      </motion.div>
    </SceneShell>
  );
}