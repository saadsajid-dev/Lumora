import { motion, type Variants } from 'framer-motion';
import type { ReactNode } from 'react';

export const baseUrl = import.meta.env.BASE_URL;

export const enterVariants: Variants = {
  initial: { opacity: 0, clipPath: 'inset(0 100% 0 0)' },
  animate: { opacity: 1, clipPath: 'inset(0 0% 0 0%)', transition: { duration: .72, ease: [0.16, 1, 0.3, 1] } },
  exit: { opacity: 0, clipPath: 'inset(0 0 0 100%)', transition: { duration: .58, ease: [0.7, 0, 0.84, 0] } },
};

export const circleRevealVariants: Variants = {
  initial: { opacity: 0, clipPath: 'circle(0% at 78% 48%)' },
  animate: { opacity: 1, clipPath: 'circle(100% at 78% 48%)', transition: { duration: .8, ease: [0.16, 1, 0.3, 1] } },
  exit: { opacity: 0, clipPath: 'circle(0% at 22% 52%)', transition: { duration: .62, ease: [0.7, 0, 0.84, 0] } },
};

export const flipVariants: Variants = {
  initial: { opacity: 0, rotateY: -70, transformPerspective: 1200 },
  animate: { opacity: 1, rotateY: 0, transformPerspective: 1200, transition: { duration: .75, ease: [0.16, 1, 0.3, 1] } },
  exit: { opacity: 0, rotateY: 70, transformPerspective: 1200, transition: { duration: .62, ease: [0.7, 0, 0.84, 0] } },
};

export function SceneShell({
  children,
  variants = enterVariants,
  className = '',
}: {
  children: ReactNode;
  variants?: Variants | Record<string, unknown>;
  className?: string;
}) {
  return (
    <motion.section
      className={`scene-viewport ${className}`}
      initial="initial"
      animate="animate"
      exit="exit"
      variants={variants as Variants}
    >
      {children}
    </motion.section>
  );
}

export function LumoraMark({ light = false }: { light?: boolean }) {
  return (
    <div className="flex items-center gap-[.65vw]" style={{ color: light ? 'var(--color-cloud)' : 'var(--color-ink)' }}>
      <span className="relative block h-[1.15vw] w-[1.15vw] min-h-[11px] min-w-[11px] rounded-full" style={{ background: 'var(--color-coral)' }}>
        <span className="absolute left-[34%] top-[-22%] h-[45%] w-[32%] rounded-full rotate-[28deg]" style={{ background: 'var(--color-amber)' }} />
      </span>
      <span className="text-[clamp(12px,1.15vw,23px)] font-semibold tracking-[-.05em]">lumora</span>
    </div>
  );
}

export function Kicker({ children, light = false }: { children: ReactNode; light?: boolean }) {
  return <div className="mono-label" style={{ color: light ? 'rgba(251,249,244,.67)' : 'var(--color-ink-soft)' }}>{children}</div>;
}

export function TypeLine({ children, delay = 0, className = '' }: { children: React.ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: '1.2vw' }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: .62, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function IndexStamp({ value, light = false }: { value: string; light?: boolean }) {
  return <div className="absolute right-[7.2vw] top-[6.5vw] mono-label flex items-center gap-[.55vw]" style={{ color: light ? 'rgba(251,249,244,.68)' : 'var(--color-ink-soft)' }}><span className="h-[.38vw] w-[.38vw] rounded-full" style={{ background: 'var(--color-coral)' }} />{value}</div>;
}

export function AudioWave({ color = 'var(--color-coral)' }: { color?: string }) {
  const bars = [20, 38, 28, 58, 38, 74, 45, 28, 60, 34, 22, 48, 30, 66, 36, 24, 52, 28];
  return (
    <div className="flex h-[2vw] min-h-[18px] items-center gap-[.18vw]" aria-hidden="true">
      {bars.map((height, index) => (
        <motion.span
          key={index}
          className="w-[.22vw] min-w-[2px] rounded-full"
          style={{ height: `${height}%`, background: color }}
          animate={{ scaleY: [1, index % 3 === 0 ? .56 : 1.15, 1] }}
          transition={{ repeat: Infinity, duration: 1.7 + index * .035, delay: index * .045, ease: 'easeInOut' }}
        />
      ))}
    </div>
  );
}

export function ProgressRail({ active }: { active: number }) {
  return (
    <div className="absolute bottom-[6.5vw] left-[7.2vw] right-[7.2vw] flex items-center gap-[.6vw]">
      {[0, 1, 2, 3, 4].map((item) => (
        <motion.span
          key={item}
          className="h-[2px] flex-1 origin-left"
          style={{ background: item <= active ? 'var(--color-coral)' : 'var(--color-line)' }}
          animate={{ scaleX: item <= active ? 1 : .64 }}
          transition={{ duration: .6, ease: [0.16, 1, 0.3, 1] }}
        />
      ))}
    </div>
  );
}