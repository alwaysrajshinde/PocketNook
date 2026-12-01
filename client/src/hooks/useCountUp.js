import { useState, useEffect, useRef } from 'react';

/**
 * Smoothly animates a numeric value from its previous value to the new target
 * using ease-out cubic timing, waiting until `enabled` is true (e.g. after
 * any welcome overlay is dismissed) and respecting prefers-reduced-motion.
 */
export default function useCountUp(targetValue, duration = 520, enabled = true) {
  const numericTarget = Number(targetValue) || 0;
  const [displayValue, setDisplayValue] = useState(() => {
    if (!enabled) return 0;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return numericTarget;
    }
    return 0;
  });
  const currentRef = useRef(displayValue);
  const rafRef = useRef(null);

  useEffect(() => {
    if (!enabled) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      currentRef.current = 0;
      setDisplayValue(0);
      return undefined;
    }

    const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      currentRef.current = numericTarget;
      setDisplayValue(numericTarget);
      return undefined;
    }

    const from = currentRef.current;
    const delta = numericTarget - from;
    if (Math.abs(delta) < 0.01) {
      currentRef.current = numericTarget;
      setDisplayValue(numericTarget);
      return undefined;
    }

    const startTs = performance.now();
    const tick = (ts) => {
      const progress = Math.min(1, (ts - startTs) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(from + delta * eased);
      currentRef.current = next;
      setDisplayValue(next);
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        currentRef.current = numericTarget;
        setDisplayValue(numericTarget);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [numericTarget, duration, enabled]);

  return displayValue;
}
