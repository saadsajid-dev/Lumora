import { motion } from 'framer-motion';

import { AudioWave, IndexStamp, Kicker, LumoraMark, SceneShell, TypeLine, baseUrl } from './SceneShared';

export function Scene3() {
  return (
    <SceneShell variants={{
      initial: { opacity: 0, rotateY: -70, transformPerspective: 1200 },
      animate: { opacity: 1, rotateY: 0, transformPerspective: 1200, transition: { duration: .76, ease: [0.16, 1, 0.3, 1] } },
      exit: { opacity: 0, rotateY: 70, transformPerspective: 1200, transition: { duration: .6, ease: [0.7, 0, 0.84, 0] } },
    }} className="bg-[var(--color-paper)]">
      <div className="absolute left-[7.2vw] top-[6.5vw]"><LumoraMark /></div>
      <IndexStamp value="03 / leave a message" />
      <div className="absolute left-[7.2vw] top-[15vw] w-[30vw]">
        <Kicker>make it yours</Kicker>
        <TypeLine delay={.16}><h2 className="scene-title mt-[1.4vw]">Add the<br /><em className="font-normal">little things.</em></h2></TypeLine>
        <TypeLine delay={.4}><p className="scene-subtitle mt-[1.8vw] max-w-[19vw]">A voice, a frame, a moving picture — whatever the moment needs.</p></TypeLine>
      </div>
      <motion.div className="ui-card absolute right-[7.2vw] top-[9vw] h-[36vw] w-[39vw] overflow-hidden rounded-[.45vw] p-[1.7vw]" initial={{ opacity: 0, x: '4vw', rotate: 2 }} animate={{ opacity: 1, x: 0, rotate: 0 }} transition={{ delay: .15, duration: .85, ease: [0.16, 1, 0.3, 1] }}>
        <div className="flex items-center justify-between"><div><span className="text-[clamp(9px,.75vw,15px)] text-[var(--color-ink-soft)]">memory / 03</span><h3 className="display mt-[.35vw] text-[clamp(20px,2.1vw,42px)] leading-none">June light</h3></div><span className="rounded-full bg-[var(--color-coral-soft)] px-[.65vw] py-[.35vw] text-[clamp(8px,.65vw,13px)] text-[var(--color-ink)]">draft</span></div>
        <div className="my-[1.4vw] hairline" />
        <motion.div className="relative h-[11vw] overflow-hidden rounded-[.25vw]" initial={{ opacity: 0, scale: .92 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: .5, duration: .65 }}>
          <img className="photo h-full w-full" src={`${baseUrl}images/coastal-window.png`} alt="" />
          <div className="absolute inset-0 bg-gradient-to-t from-[rgba(32,37,56,.52)] to-transparent" />
          <span className="absolute bottom-[.9vw] left-[1vw] text-[clamp(10px,.85vw,17px)] text-[var(--color-cloud)]">the train home</span>
        </motion.div>
        <div className="mt-[1.2vw] grid grid-cols-3 gap-[.7vw]">
          <motion.div className="rounded-[.2vw] border border-[var(--color-line)] p-[.75vw]" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .68 }}>
            <div className="mb-[.45vw] flex items-center justify-between"><span className="text-[clamp(8px,.65vw,13px)] font-semibold">voice note</span><span className="text-[var(--color-coral)]">●</span></div><AudioWave />
            <div className="mt-[.35vw] text-[clamp(7px,.56vw,11px)] text-[var(--color-ink-soft)]">0:18 / from Mara</div>
          </motion.div>
          <motion.div className="overflow-hidden rounded-[.2vw] border border-[var(--color-line)]" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .8 }}>
            <img className="photo h-[5.3vw] w-full" src={`${baseUrl}images/memory-hands.png`} alt="" />
            <div className="px-[.7vw] py-[.42vw] text-[clamp(8px,.63vw,12px)] font-semibold">image / 01</div>
          </motion.div>
          <motion.div className="overflow-hidden rounded-[.2vw] border border-[var(--color-line)]" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .92 }}>
            <img className="photo h-[5.3vw] w-full" src={`${baseUrl}images/note-recorder.png`} alt="" />
            <div className="px-[.7vw] py-[.42vw] text-[clamp(8px,.63vw,12px)] font-semibold">video / 01</div>
          </motion.div>
        </div>
      </motion.div>
    </SceneShell>
  );
}