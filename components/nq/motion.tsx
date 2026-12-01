'use client';

/**
 * Soft motion for UI v2 — every animation in the app goes through here so the
 * timing stays consistent and prefers-reduced-motion turns all of it off.
 */

import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion, animate, type Variants } from 'framer-motion';

export const EASE = [0.22, 1, 0.36, 1] as const;          // soft ease-out
export const SPRING = { type: 'spring', stiffness: 380, damping: 32, mass: 0.8 } as const;
export const SPRING_SOFT = { type: 'spring', stiffness: 220, damping: 28 } as const;

const riseVariants: Variants = {
  hidden: { opacity: 0, y: 10 },
  show:   { opacity: 1, y: 0, transition: { duration: 0.45, ease: EASE } },
};

/** Fades and lifts children in, one after the other */
export function Stagger({
  children, className, delay = 0, step = 0.045, as = 'div',
}: { children: React.ReactNode; className?: string; delay?: number; step?: number; as?: 'div' | 'ul' | 'section' }) {
  const reduce = useReducedMotion();
  const Comp = motion[as];
  return (
    <Comp
      className={className}
      initial={reduce ? false : 'hidden'}
      animate="show"
      variants={{ hidden: {}, show: { transition: { staggerChildren: step, delayChildren: delay } } }}
    >
      {children}
    </Comp>
  );
}

export function Rise({ children, className, as = 'div', style }: { children: React.ReactNode; className?: string; as?: 'div' | 'li' | 'section'; style?: React.CSSProperties }) {
  const Comp = motion[as];
  return <Comp className={className} variants={riseVariants} style={style}>{children}</Comp>;
}

/** Stand-alone reveal for things that are not inside a <Stagger> */
export function Reveal({ children, className, delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: EASE, delay }}
    >
      {children}
    </motion.div>
  );
}

/** Counts up to `value` when it mounts (and again from the old value when it changes) */
export function CountUp({
  value, format, duration = 1.1, className,
}: { value: number; format?: (n: number) => string; duration?: number; className?: string }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  const from = useRef(0);

  useEffect(() => {
    if (reduce) { setShown(value); from.current = value; return; }
    const controls = animate(from.current, value, {
      duration, ease: EASE, delay: 0.15,
      onUpdate: v => setShown(v),
      onComplete: () => { from.current = value; },
    });
    // safety net: if animation frames are paused (background tab), still land on the real value
    const done = setTimeout(() => { setShown(value); from.current = value; }, (duration + 0.6) * 1000);
    return () => { controls.stop(); clearTimeout(done); };
  }, [value, duration, reduce]);

  const n = Number.isInteger(value) ? Math.round(shown) : Math.round(shown * 10) / 10;
  return <span className={className}>{format ? format(n) : n.toLocaleString('en-US')}</span>;
}

/** Height/width grow used by bars; returns props for a motion element */
export function useGrow(delay = 0) {
  const reduce = useReducedMotion();
  return (axis: 'y' | 'x' = 'y', i = 0) => ({
    initial: reduce ? false : axis === 'y' ? { scaleY: 0 } : { scaleX: 0 },
    animate: axis === 'y' ? { scaleY: 1 } : { scaleX: 1 },
    transition: { duration: 0.7, ease: EASE, delay: delay + i * 0.05 },
    style: { transformOrigin: axis === 'y' ? 'bottom' : 'var(--grow-origin, right)' },
  });
}

export { motion, AnimatePresence, LayoutGroup, useReducedMotion } from 'framer-motion';
