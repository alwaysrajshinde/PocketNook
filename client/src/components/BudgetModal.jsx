import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { getCycleDateRange, getCurrentCycleMonthKey, loadCycleStartDay, BUDGET_CYCLE_EVENT } from '../utils/budgetCycle';

/**
 * Flagship Apple-Wallet / Metal-Card FLIP expansion modal:
 * - True FLIP 3D arc flight from the tapped card's exact bounding rect
 * - Animated balance count-up + animated progress bar fill
 * - Holographic 1px lit rim + diagonal metallic sheen sweep
 * - Interactive 3D pointer/touch tilt + live specular glare
 * - Tap card to flip 180° in 3D for back-of-card pace details; tap outside to fly back & close
 */
export default function BudgetModal({
  isOpen,
  onClose,
  sourceRect = null,
  dashboardData,
  selectedMonth,
  formatCurrency
}) {
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [phase, setPhase] = useState('closed'); // 'closed' | 'entering' | 'open' | 'closing'
  const [flipTransform, setFlipTransform] = useState('translate3d(0, 28px, 0) scale(0.88)');
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  const [isFlipped, setIsFlipped] = useState(false);
  const [sheenRun, setSheenRun] = useState(false);
  const [barReady, setBarReady] = useState(false);
  const [displayRemaining, setDisplayRemaining] = useState(0);

  const cardRef = useRef(null);
  const closeTimerRef = useRef(null);
  const sheenTimerRef = useRef(null);
  const countRafRef = useRef(null);

  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const budget = Number(dashboardData?.budget || 0);
  const spent = Number(dashboardData?.total_spent || 0);
  const remaining = budget - spent;
  const isOverBudget = budget > 0 && remaining < 0;
  const percentSpentVal = budget > 0 ? Math.round((spent / budget) * 1000) / 10 : 0;
  const percentLeftVal = Math.max(0, Math.round((100 - percentSpentVal) * 10) / 10);

  const [cycleStartDay, setCycleStartDay] = useState(() => loadCycleStartDay());

  useEffect(() => {
    const onCycle = (e) => setCycleStartDay(e?.detail?.cycleStartDay || loadCycleStartDay());
    window.addEventListener(BUDGET_CYCLE_EVENT, onCycle);
    return () => window.removeEventListener(BUDGET_CYCLE_EVENT, onCycle);
  }, []);

  const now = new Date();
  const cycleRange = getCycleDateRange(selectedMonth || getCurrentCycleMonthKey(cycleStartDay, now), cycleStartDay);
  const endParts = cycleRange.end.split('-').map((v) => parseInt(v, 10));
  const endDateObj = new Date(endParts[0], endParts[1] - 1, endParts[2]);
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysLeft = Math.max(1, Math.round((endDateObj - todayMidnight) / 86400000) + 1);
  const safePerDay = budget > 0 ? Math.max(0, remaining / daysLeft) : 0;

  const computeInvertedTransform = useCallback(() => {
    if (reducedMotion || !sourceRect || !cardRef.current) {
      return 'translate3d(0, 22px, 0) scale(0.9)';
    }
    const target = cardRef.current.getBoundingClientRect();
    if (!target.width || !target.height) {
      return 'translate3d(0, 22px, 0) scale(0.9)';
    }
    const dx = (sourceRect.left + sourceRect.width / 2) - (target.left + target.width / 2);
    const dy = (sourceRect.top + sourceRect.height / 2) - (target.top + target.height / 2);
    const sx = Math.max(0.4, Math.min(1.15, sourceRect.width / target.width));
    const sy = Math.max(0.4, Math.min(1.15, sourceRect.height / target.height));
    return `perspective(1200px) translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)}) rotateX(14deg) rotateY(-6deg)`;
  }, [sourceRect, reducedMotion]);

  const exitMs = reducedMotion ? 140 : 260;

  const handleDismiss = useCallback(() => {
    if (phase === 'closing' || phase === 'closed') return;
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
    setSheenRun(false);
    setBarReady(false);
    setIsFlipped(false);
    setFlipTransform(computeInvertedTransform());
    setPhase('closing');

    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setShouldRender(false);
      setPhase('closed');
      onClose();
    }, exitMs);
  }, [phase, computeInvertedTransform, onClose, exitMs]);

  useEffect(() => {
    let raf1;
    let raf2;
    if (isOpen) {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      if (sheenTimerRef.current) clearTimeout(sheenTimerRef.current);
      if (countRafRef.current) cancelAnimationFrame(countRafRef.current);

      setSheenRun(false);
      setBarReady(false);
      setIsFlipped(false);
      setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
      setDisplayRemaining(reducedMotion ? remaining : 0);
      setShouldRender(true);
      setPhase('entering');

      raf1 = requestAnimationFrame(() => {
        setFlipTransform(computeInvertedTransform());
        raf2 = requestAnimationFrame(() => {
          setPhase('open');
          setFlipTransform('perspective(1200px) translate3d(0, 0, 0) scale(1, 1) rotateX(0deg) rotateY(0deg)');
          if (!reducedMotion) {
            sheenTimerRef.current = setTimeout(() => {
              setSheenRun(true);
              setBarReady(true);
            }, 150);

            // Smooth ease-out cubic count-up for remaining balance
            const startTs = performance.now();
            const duration = 460;
            const step = (ts) => {
              const t = Math.min(1, (ts - startTs) / duration);
              const eased = 1 - Math.pow(1 - t, 3);
              setDisplayRemaining(Math.round(remaining * eased));
              if (t < 1) {
                countRafRef.current = requestAnimationFrame(step);
              } else {
                setDisplayRemaining(remaining);
              }
            };
            countRafRef.current = requestAnimationFrame(step);
          } else {
            setBarReady(true);
          }
        });
      });
    } else if (shouldRender) {
      setPhase('closing');
      setFlipTransform(computeInvertedTransform());
      closeTimerRef.current = setTimeout(() => {
        setShouldRender(false);
        setPhase('closed');
      }, exitMs);
    }

    return () => {
      if (raf1) cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, [isOpen, shouldRender, computeInvertedTransform, exitMs, reducedMotion, remaining]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      if (sheenTimerRef.current) clearTimeout(sheenTimerRef.current);
      if (countRafRef.current) cancelAnimationFrame(countRafRef.current);
    };
  }, []);

  useEffect(() => {
    if (!shouldRender) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') handleDismiss();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shouldRender, handleDismiss]);

  const handlePointerMove = (e) => {
    if (reducedMotion || phase !== 'open' || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const ry = (x - 0.5) * 14;
    const rx = (0.5 - y) * 14;
    setTilt({ rx, ry, gx: x * 100, gy: y * 100, active: true });
  };

  const handlePointerLeave = () => {
    if (tilt.active) {
      setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
    }
  };

  if (!shouldRender) return null;

  const isBackdropVisible = phase === 'open';

  const outerTransform = tilt.active && phase === 'open'
    ? `perspective(1200px) translate3d(0, 0, 0) scale(1.02) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`
    : flipTransform;

  const outerTransition = reducedMotion
    ? 'opacity 150ms ease'
    : tilt.active
    ? 'transform 85ms ease-out'
    : phase === 'open'
    ? 'transform 430ms cubic-bezier(0.22, 1.14, 0.36, 1), opacity 220ms ease'
    : 'transform 250ms cubic-bezier(0.4, 0, 0.2, 1), opacity 200ms ease';

  const flipInnerTransform = reducedMotion
    ? 'none'
    : isFlipped
    ? 'rotateY(180deg)'
    : 'rotateY(0deg)';

  return createPortal(
    <div
      data-testid="budget-card-backdrop"
      onClick={handleDismiss}
      style={{
        touchAction: 'none',
        overscrollBehavior: 'contain',
        transition: `opacity ${isBackdropVisible ? 280 : exitMs}ms ${isBackdropVisible ? 'cubic-bezier(0.16, 1, 0.3, 1)' : 'ease-in'}`
      }}
      className={`fixed inset-0 z-[10040] flex items-center justify-center p-5 bg-slate-950/60 backdrop-blur-md ${
        isBackdropVisible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-label="Budget Card Details"
        onClick={(e) => {
          e.stopPropagation();
          if (!reducedMotion && phase === 'open') {
            setIsFlipped((prev) => !prev);
          }
        }}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={{
          perspective: '1400px',
          willChange: 'transform, opacity',
          transform: outerTransform,
          opacity: phase === 'open' ? 1 : phase === 'entering' ? 0.88 : 0,
          transition: outerTransition
        }}
        className="w-full max-w-sm cursor-pointer select-none"
      >
        <div
          style={{
            transformStyle: 'preserve-3d',
            transform: flipInnerTransform,
            transition: reducedMotion ? 'none' : 'transform 560ms cubic-bezier(0.22, 1.08, 0.36, 1)'
          }}
          className="relative w-full"
        >
          {/* ================= FRONT FACE ================= */}
          <div
            style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
            className="relative overflow-hidden w-full rounded-[26px] p-6 bg-gradient-to-br from-[#0F1B33] via-[#13284A] to-[#1D5E9E] dark:from-[#F2F6FC] dark:via-[#E3ECF8] dark:to-[#CFE0F5] text-white dark:text-[#0B1220] border border-white/25 dark:border-white/90 shadow-[0_30px_75px_-14px_rgba(11,18,32,0.8),inset_0_1px_0_rgba(255,255,255,0.4)] space-y-5"
          >
            {/* Interactive Pointer Specular Glare */}
            {!reducedMotion && (
              <div
                className="pointer-events-none absolute inset-0 transition-opacity duration-300"
                style={{
                  opacity: tilt.active ? 0.42 : 0.14,
                  background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.6), transparent 52%)`
                }}
              />
            )}

            {/* Diagonal Metallic Sheen Sweep */}
            {!reducedMotion && (
              <div
                className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 bg-gradient-to-r from-transparent via-white/35 dark:via-white/65 to-transparent"
                style={{
                  transform: sheenRun
                    ? 'translateX(350%) skewX(-22deg)'
                    : 'translateX(-40%) skewX(-22deg)',
                  transition: sheenRun ? 'transform 760ms cubic-bezier(0.22, 1, 0.3, 1)' : 'none'
                }}
              />
            )}

            {/* Top Row: EMV Chip + Brand + Status */}
            <div className="relative flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-6 rounded-md bg-gradient-to-br from-amber-200 via-amber-300 to-amber-500/90 border border-white/30 shadow-inner flex items-center justify-center flex-shrink-0">
                  <div className="w-4 h-3 border border-amber-700/35 rounded-[2px]" />
                </div>
                <span className="text-[10px] font-bold tracking-[0.14em] uppercase text-white/75 dark:text-[#0B1220]/65 truncate">
                  {budget > 0 ? 'Remaining Budget' : 'Monthly Budget'}
                </span>
              </div>

              {budget > 0 && (
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold flex-shrink-0 ${
                  isOverBudget
                    ? 'bg-rose-500/25 text-rose-200 dark:bg-rose-500/15 dark:text-rose-700'
                    : percentSpentVal >= 80
                    ? 'bg-amber-400/25 text-amber-100 dark:bg-amber-500/15 dark:text-amber-700'
                    : 'bg-emerald-400/20 text-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-700'
                }`}>
                  {isOverBudget ? 'Over Limit' : percentSpentVal >= 80 ? 'Near Limit' : 'On Track'}
                </span>
              )}
            </div>

            {/* Animated Balance Hero */}
            <div className="relative space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className={`text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums ${
                  isOverBudget ? 'text-rose-300 dark:text-rose-600' : 'text-white dark:text-[#0B1220]'
                }`}>
                  {budget > 0
                    ? (isOverBudget
                      ? `-${formatCurrency(Math.abs(displayRemaining))}`
                      : formatCurrency(displayRemaining))
                    : 'No Limit Set'}
                </span>
                {budget > 0 && (
                  <span className="text-xs font-semibold text-white/70 dark:text-[#0B1220]/60 tabular-nums">
                    / {formatCurrency(budget)}
                  </span>
                )}
              </div>
              <p className="text-[11px] font-mono tracking-wider text-white/60 dark:text-[#0B1220]/55">
                •••• {cycleRange.shortLabel || selectedMonth || 'BUDGET'}
              </p>
            </div>

            {/* Animated Progress Bar */}
            {budget > 0 && (
              <div className="relative space-y-1.5">
                <div className="w-full h-2 rounded-full bg-white/15 dark:bg-[#0B1220]/12 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      percentSpentVal >= 100
                        ? 'bg-rose-400 dark:bg-rose-500'
                        : percentSpentVal >= 80
                        ? 'bg-amber-300 dark:bg-amber-500'
                        : 'bg-sky-300 dark:bg-[#1D72B8]'
                    }`}
                    style={{
                      width: barReady ? `${Math.min(percentSpentVal, 100)}%` : '0%',
                      transition: reducedMotion ? 'none' : 'width 580ms cubic-bezier(0.22, 1, 0.36, 1)'
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-white/75 dark:text-[#0B1220]/65 tabular-nums">
                  <span>{percentSpentVal}% used</span>
                  <span>{percentLeftVal}% left</span>
                </div>
              </div>
            )}

            {/* Staggered Card Breakdown Strip */}
            <div
              style={{
                transition: reducedMotion
                  ? 'none'
                  : 'opacity 280ms ease 140ms, transform 300ms cubic-bezier(0.16, 1, 0.3, 1) 140ms',
                opacity: phase === 'open' ? 1 : 0,
                transform: phase === 'open' || reducedMotion ? 'translate3d(0, 0, 0)' : 'translate3d(0, 10px, 0)'
              }}
              className="relative grid grid-cols-3 gap-2 rounded-2xl bg-white/10 dark:bg-[#0B1220]/8 border border-white/10 dark:border-[#0B1220]/10 p-3"
            >
              <div>
                <span className="text-[10px] text-white/65 dark:text-[#0B1220]/60 block">Spent</span>
                <span className="text-xs font-bold tabular-nums mt-0.5 block truncate">
                  {formatCurrency(spent)}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-white/65 dark:text-[#0B1220]/60 block">Limit</span>
                <span className="text-xs font-bold tabular-nums mt-0.5 block truncate">
                  {budget > 0 ? formatCurrency(budget) : '—'}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-white/65 dark:text-[#0B1220]/60 block">Safe / Day</span>
                <span className="text-xs font-bold tabular-nums mt-0.5 block truncate">
                  {budget > 0 ? formatCurrency(Math.round(safePerDay)) : '—'}
                </span>
              </div>
            </div>
          </div>

          {/* ================= BACK FACE (180° 3D FLIP) ================= */}
          <div
            style={{
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              transform: 'rotateY(180deg)'
            }}
            className="absolute inset-0 overflow-hidden w-full rounded-[26px] p-6 bg-gradient-to-br from-[#0A1428] via-[#102240] to-[#184B82] dark:from-[#E8EFF8] dark:via-[#DCE7F6] dark:to-[#C6DAF2] text-white dark:text-[#0B1220] border border-white/25 dark:border-white/90 shadow-[0_30px_75px_-14px_rgba(11,18,32,0.8),inset_0_1px_0_rgba(255,255,255,0.4)] flex flex-col justify-between"
          >
            {/* Magnetic Stripe */}
            <div className="-mx-6 h-10 bg-black/45 dark:bg-[#0B1220]/85 mt-1" />

            <div className="space-y-3 my-auto py-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white/65 dark:text-[#0B1220]/60">
                  {cycleRange.isCustom ? 'Days left in cycle' : 'Days left in month'}
                </span>
                <span className="font-bold tabular-nums">{daysLeft} days</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-white/65 dark:text-[#0B1220]/60">Daily safe pace</span>
                <span className="font-bold tabular-nums">
                  {budget > 0 ? `${formatCurrency(Math.round(safePerDay))} / day` : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-white/65 dark:text-[#0B1220]/60">Billing cycle</span>
                <span className="font-mono font-bold">{cycleRange.shortLabel || selectedMonth || 'CURRENT'}</span>
              </div>
            </div>

            <div className="flex items-center justify-between text-[10px] font-semibold tracking-wider uppercase text-white/55 dark:text-[#0B1220]/55 pt-2 border-t border-white/10 dark:border-[#0B1220]/10">
              <span>PocketNook Vault</span>
              <span>Tap card to flip</span>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
