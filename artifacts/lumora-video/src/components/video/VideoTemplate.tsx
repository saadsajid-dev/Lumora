import { useVideoPlayer } from '@/lib/video';
import { AnimatePresence, motion } from 'framer-motion';

import { Scene1 } from './video_scenes/Scene1';
import { Scene2 } from './video_scenes/Scene2';
import { Scene3 } from './video_scenes/Scene3';
import { Scene4 } from './video_scenes/Scene4';
import { Scene5 } from './video_scenes/Scene5';
import { Scene6 } from './video_scenes/Scene6';
import { Scene7 } from './video_scenes/Scene7';
import { Scene8 } from './video_scenes/Scene8';

const SCENE_DURATIONS = {
  create: 2400,
  stop: 2500,
  message: 3200,
  preview: 2600,
  share: 2700,
  normal: 3000,
  immersive: 3100,
  close: 3500,
};

export default function VideoTemplate() {
  const { currentScene } = useVideoPlayer({
    durations: SCENE_DURATIONS,
  });

  return (
    <div className="lumora-frame">
      {/* These anchors stay mounted: the orbit, grid, and tiny page marker evolve while the foreground scenes change. */}
      <motion.div
        className="pointer-events-none absolute -right-[12vw] -top-[19vw] z-[1] h-[58vw] w-[58vw] rounded-full"
        style={{ border: '1px solid rgba(32,37,56,.12)' }}
        animate={{
          x: [0, currentScene % 2 === 0 ? '-1vw' : '1.8vw', 0],
          y: [0, currentScene % 3 === 0 ? '1vw' : '-1.2vw', 0],
          rotate: currentScene * 3,
        }}
        transition={{ duration: 2.2, ease: [0.16, 1, 0.3, 1] }}
      />
      <motion.div
        className="pointer-events-none absolute left-[-8vw] bottom-[-18vw] z-[1] h-[42vw] w-[42vw] rounded-full"
        style={{ border: '1px solid rgba(233,117,98,.18)' }}
        animate={{ scale: currentScene === 6 ? 1.16 : 1, x: currentScene === 4 ? '2vw' : 0 }}
        transition={{ duration: 1.3, ease: [0.16, 1, 0.3, 1] }}
      />
      <motion.div
        className="pointer-events-none absolute left-[3.4vw] top-[3.4vw] z-[2] h-[.45vw] w-[.45vw] rounded-full"
        style={{ background: 'var(--color-coral)' }}
        animate={{ opacity: [0.45, 1, 0.45], scale: currentScene === 7 ? 1.7 : 1 }}
        transition={{ opacity: { repeat: Infinity, duration: 2.2 }, scale: { duration: .8 } }}
      />
      <div className="pointer-events-none absolute inset-0 z-[1] opacity-[.18]" style={{ backgroundImage: 'linear-gradient(rgba(32,37,56,.1) 1px, transparent 1px), linear-gradient(90deg, rgba(32,37,56,.1) 1px, transparent 1px)', backgroundSize: '8vw 8vw', maskImage: 'linear-gradient(to bottom, black, transparent 72%)' }} />
      <AnimatePresence mode="sync" initial={false}>
        {currentScene === 0 && <Scene1 key="create" />}
        {currentScene === 1 && <Scene2 key="stop" />}
        {currentScene === 2 && <Scene3 key="message" />}
        {currentScene === 3 && <Scene4 key="preview" />}
        {currentScene === 4 && <Scene5 key="share" />}
        {currentScene === 5 && <Scene6 key="normal" />}
        {currentScene === 6 && <Scene7 key="immersive" />}
        {currentScene === 7 && <Scene8 key="close" />}
      </AnimatePresence>
    </div>
  );
}
