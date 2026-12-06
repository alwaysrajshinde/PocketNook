import React, { useEffect, useState } from 'react';

function easeOutExpo(t) {
  return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

const GLINTS = [
  { tx: '-42px', ty: '-40px', delay: '370ms', size: 'w-2 h-2', color: 'bg-amber-300' },
  { tx: '44px', ty: '-38px', delay: '390ms', size: 'w-2 h-2', color: 'bg-emerald-300' },
  { tx: '-22px', ty: '-54px', delay: '420ms', size: 'w-1.5 h-1.5', color: 'bg-sky-300' },
  { tx: '24px', ty: '-52px', delay: '440ms', size: 'w-1.5 h-1.5', color: 'bg-amber-200' },
  { tx: '0px', ty: '-60px', delay: '380ms', size: 'w-2.5 h-2.5', color: 'bg-emerald-400' },
  { tx: '-50px', ty: '-16px', delay: '410ms', size: 'w-1.5 h-1.5', color: 'bg-teal-300' },
  { tx: '50px', ty: '-14px', delay: '430ms', size: 'w-1.5 h-1.5', color: 'bg-amber-300' }
];

export default function ExpenseAddedCelebration({
  celebration,
  formatCurrency = (v) => `₹${Math.round(Number(v || 0)).toLocaleString('en-IN')}`,
  onDismiss
}) {
  const [displayAmount, setDisplayAmount] = useState(0);
  const [barPct, setBarPct] = useState(0);
  const [isClosing, setIsClosing] = useState(false);

  const amount = Math.abs(parseFloat(celebration?.amount) || 0);
  const budget = parseFloat(celebration?.budget) || 0;
  const prevSpent = parseFloat(celebration?.previousSpent) || 0;
  const newSpent = prevSpent + amount;
  const prevPct = budget > 0 ? Math.min(100, Math.round((prevSpent / budget) * 100)) : 0;
  const newPct = budget > 0 ? Math.min(100, Math.round((newSpent / budget) * 100)) : 0;
  const remaining = budget > 0 ? budget - newSpent : null;
  const isOver = remaining !== null && remaining < 0;

  const handleClose = () => {
    setIsClosing(true);
    setTimeout(() => {
      onDismiss?.();
    }, 200);
  };

  useEffect(() => {
    if (!celebration) return undefined;
    setIsClosing(false);
    setBarPct(prevPct);

    const hapticTimer = setTimeout(() => {
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate([16, 26, 22]);
        }
      } catch {}
    }, 360);

    let rafId = 0;
    const duration = 580;
    const start = performance.now();
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      setDisplayAmount(Math.round(amount * easeOutExpo(progress)));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplayAmount(amount);
      }
    };
    rafId = requestAnimationFrame(tick);

    const barTimer = setTimeout(() => setBarPct(newPct), 240);
    const closeTimer = setTimeout(() => setIsClosing(true), 2300);

    return () => {
      clearTimeout(hapticTimer);
      clearTimeout(barTimer);
      clearTimeout(closeTimer);
      cancelAnimationFrame(rafId);
    };
  }, [celebration, amount, prevPct, newPct]);

  if (!celebration) return null;

  return (
    <div
      key={celebration.id}
      data-testid="expense-added-celebration"
      className={`fixed inset-0 z-[70] pointer-events-none flex items-center justify-center p-4 transition-opacity duration-200 ${
        isClosing ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <div
        onClick={handleClose}
        className={`pointer-events-auto cursor-pointer relative w-full max-w-[304px] rounded-[32px] bg-gradient-to-b from-[#111C33]/96 via-[#0B1220]/98 to-[#060A13] text-white shadow-[0_32px_80px_-14px_rgba(29,114,184,0.5)] border border-white/15 px-6 pt-7 pb-5 text-center transition-all duration-200 ${
          isClosing ? 'scale-95 translate-y-2 opacity-0' : 'animate-expense-spring'
        }`}
      >
        {/* PocketNook 3D Coin-Into-Pocket Scene */}
        <div className="relative mx-auto w-32 h-26 flex items-end justify-center mb-2 select-none">
          {/* Emerald-gold bloom aura behind pocket when coin lands */}
          <div className="pointer-events-none absolute left-1/2 bottom-4 -translate-x-1/2 w-28 h-20 rounded-full bg-gradient-to-tr from-emerald-400/25 via-sky-400/20 to-amber-300/25 blur-xl animate-pocket-aura" />

          {/* Upward glints when coin lands */}
          <div className="pointer-events-none absolute left-1/2 bottom-10 -translate-x-1/2 z-30">
            {GLINTS.map((g, i) => (
              <span
                key={i}
                className={`absolute rounded-full ${g.size} ${g.color} animate-glint-rise`}
                style={{
                  '--tx': g.tx,
                  '--ty': g.ty,
                  animationDelay: g.delay
                }}
              />
            ))}
          </div>

          {/* Layered Pocket Body */}
          <div className="relative w-26 h-17 animate-pocket-squish">
            {/* Pocket Back Interior + Inner Shadow (z-0) */}
            <div className="absolute inset-x-1.5 top-0 h-6 rounded-t-xl bg-[#040811] border-t border-x border-sky-300/35 shadow-[inset_0_4px_10px_rgba(0,0,0,0.8)]" />

            {/* Printed Mini Receipt Slip tucking inside pocket (z-10) */}
            <div className="absolute left-3.5 top-0 w-11 h-12 rounded-t-lg bg-gradient-to-b from-white to-slate-200 border border-white/90 shadow-md animate-receipt-tuck z-10 flex flex-col items-center justify-start pt-1.5 px-1.5 gap-1">
              <span className="text-[6.5px] font-black uppercase tracking-wider text-emerald-600 leading-none">
                PAID
              </span>
              <span className="w-full h-0.5 rounded-full bg-slate-400/70" />
              <span className="w-3/4 h-0.5 rounded-full bg-slate-400/50" />
            </div>

            {/* Embossed Golden Rupee Coin arcing into pocket (z-10) */}
            <div className="absolute right-3.5 -top-2 w-10 h-10 rounded-full bg-gradient-to-br from-amber-200 via-amber-400 to-amber-600 border-2 border-amber-100 shadow-[0_8px_20px_rgba(251,191,36,0.6)] flex items-center justify-center animate-coin-arc z-10">
              <div className="w-7 h-7 rounded-full border border-amber-700/35 bg-gradient-to-tr from-amber-500/30 to-amber-100/35 flex items-center justify-center text-[#0B1220] font-black text-sm">
                ₹
              </div>
            </div>

            {/* Stitched Pocket Front Lip with Metallic Rivets (z-20) */}
            <div className="absolute inset-x-0 bottom-0 h-[52px] rounded-b-[20px] rounded-t-lg bg-gradient-to-b from-[#1E78C1] via-[#175B94] to-[#0C355C] border border-sky-300/45 shadow-[0_10px_24px_rgba(11,18,32,0.7),inset_0_1px_0_rgba(255,255,255,0.28)] z-20 flex flex-col items-center justify-center overflow-hidden">
              {/* Stitched pocket seam */}
              <div className="absolute inset-x-1.5 top-1.5 bottom-1.5 rounded-b-[15px] border border-dashed border-sky-200/45 pointer-events-none" />
              {/* Left & right metallic pocket rivets */}
              <span className="absolute left-2.5 top-2 w-1.5 h-1.5 rounded-full bg-gradient-to-br from-slate-100 to-slate-400 shadow-xs" />
              <span className="absolute right-2.5 top-2 w-1.5 h-1.5 rounded-full bg-gradient-to-br from-slate-100 to-slate-400 shadow-xs" />
              {/* Pocket rim flash on coin landing */}
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-amber-200/40 to-transparent animate-pocket-flash pointer-events-none" />
              <span className="relative text-[9px] font-black uppercase tracking-[0.22em] text-sky-100/95 mt-0.5 drop-shadow-xs">
                PocketNook
              </span>
            </div>
          </div>
        </div>

        {/* Status badge */}
        <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span>Tucked In</span>
          {celebration.paymentMode && (
            <>
              <span className="text-white/30">·</span>
              <span className="text-sky-300">{celebration.paymentMode}</span>
            </>
          )}
        </div>

        {/* Smoothly counted-up amount */}
        <div className="mt-2 text-[34px] leading-none font-black tracking-tight tabular-nums text-white">
          {formatCurrency(displayAmount)}
        </div>

        <div className="mt-1.5 text-xs font-semibold text-slate-200 truncate px-2">
          {celebration.description}
        </div>

        {celebration.category && (
          <div className="mt-0.5 text-[11px] font-medium text-slate-400">
            {celebration.category}
          </div>
        )}

        {/* Animated budget delta bar */}
        {budget > 0 && (
          <div className="mt-3.5 pt-3 border-t border-white/10 text-left space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400 font-medium">
                {isOver ? 'Over monthly budget' : 'Budget remaining'}
              </span>
              <span className={`font-extrabold tabular-nums ${isOver ? 'text-rose-400' : 'text-emerald-300'}`}>
                {isOver ? `-${formatCurrency(Math.abs(remaining))}` : formatCurrency(remaining)}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-700 ease-out ${
                  isOver
                    ? 'bg-gradient-to-r from-rose-500 to-pink-500'
                    : barPct >= 85
                      ? 'bg-gradient-to-r from-amber-400 to-orange-500'
                      : 'bg-gradient-to-r from-[#1D72B8] via-[#38BDF8] to-[#34D399]'
                }`}
                style={{ width: `${barPct}%` }}
              />
            </div>
          </div>
        )}

        <div className="mt-2.5 text-[9.5px] font-medium text-slate-500 tracking-wide">
          Tap to dismiss
        </div>
      </div>
    </div>
  );
}
