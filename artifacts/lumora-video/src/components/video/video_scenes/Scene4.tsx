import { motion } from 'framer-motion';

import { IndexStamp, Kicker, LumoraMark, ProgressRail, SceneShell, TypeLine } from './SceneShared';

export function Scene4() {
  return (
    <SceneShell className="bg-[#e9e2d7]">
      <div className="absolute left-[7.2vw] top-[6.5vw]"><LumoraMark /></div>
      <IndexStamp value="04 / preview the journey" />
      <div className="absolute left-[7.2vw] top-[15.2vw] w-[26vw]">
        <Kicker>before it travels</Kicker>
        <TypeLine delay={.16}><h2 className="scene-title mt-[1.3vw]">See it<br /><em className="font-normal">come together.</em></h2></TypeLine>
      </div>
      <motion.div className="absolute left-[35vw] right-[7.2vw] top-[17vw] h-[15vw]" initial={{ opacity: 0, scale: .94 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: .2, duration: .8, ease: [0.16, 1, 0.3, 1] }}>
        <svg className="absolute inset-x-0 top-[4vw] h-[5vw] w-full overflow-visible" viewBox="0 0 100 20" preserveAspectRatio="none">
          <motion.path d="M 2 10 C 22 1, 32 18, 50 10 S 77 2, 98 10" fill="none" stroke="rgba(32,37,56,.22)" strokeWidth=".5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: .28, duration: 1 }} />
        </svg>
        {[
          { left: '2%', num: '01', title: 'home', color: 'var(--color-coral)' },
          { left: '34%', num: '02', title: 'the overlook', color: 'var(--color-amber)' },
          { left: '66%', num: '03', title: 'June light', color: 'var(--color-moss)' },
          { left: '98%', num: '04', title: 'your hands', color: 'var(--color-ink)' },
        ].map((stop, index) => (
          <motion.div key={stop.num} className="absolute top-0" style={{ left: stop.left }} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .42 + index * .16, duration: .45 }}>
            <span className="display text-[clamp(30px,3.8vw,76px)] leading-none" style={{ color: stop.color }}>{stop.num}</span>
            <span className="mt-[2.2vw] block -translate-x-[.2vw] whitespace-nowrap text-[clamp(9px,.8vw,16px)] font-semibold text-[var(--color-ink-soft)]">{stop.title}</span>
          </motion.div>
        ))}
      </motion.div>
      <motion.div className="ui-card absolute bottom-[9vw] right-[7.2vw] flex w-[34vw] items-center gap-[1vw] rounded-full px-[1.2vw] py-[.8vw]" initial={{ opacity: 0, x: '3vw' }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 1.05, duration: .55 }}>
        <div className="h-[2.2vw] w-[2.2vw] overflow-hidden rounded-full"><div className="h-full w-full" style={{ background: 'linear-gradient(135deg,var(--color-coral),var(--color-amber))' }} /></div>
        <div className="flex-1"><div className="text-[clamp(9px,.72vw,14px)] font-semibold">A journey from Mara</div><div className="text-[clamp(8px,.62vw,12px)] text-[var(--color-ink-soft)]">4 stops · 3 keepsakes · 01:42</div></div>
        <div className="flex h-[2.2vw] w-[2.2vw] items-center justify-center rounded-full" style={{ background: 'var(--color-ink)', color: 'var(--color-cloud)' }}><span className="ml-[.15vw] text-[.75vw]">›</span></div>
      </motion.div>
      <ProgressRail active={1} />
    </SceneShell>
  );
}