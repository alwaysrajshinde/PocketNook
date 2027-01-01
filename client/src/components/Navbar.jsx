import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';

function NavIcon({ id }) {
  const common = {
    width: 20,
    height: 20,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.9,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    className: 'pn-nav-ic'
  };

  if (id === 'home') {
    return (
      <svg {...common}>
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <polyline points="9 22 9 12 15 12 15 22" />
      </svg>
    );
  }
  if (id === 'transactions') {
    return (
      <svg {...common}>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <line className="pb-l1" x1="8" y1="9" x2="12" y2="9" />
        <line className="pb-l2" x1="8" y1="13" x2="16" y2="13" />
        <line className="pb-l3" x1="8" y1="17" x2="14" y2="17" />
      </svg>
    );
  }
  if (id === 'add') {
    return (
      <svg {...common} strokeWidth={2.4}>
        <line x1="12" y1="5" x2="12" y2="19" />
        <line x1="5" y1="12" x2="19" y2="12" />
      </svg>
    );
  }
  if (id === 'reports') {
    return (
      <svg {...common}>
        <line className="in-b1" x1="6" y1="20" x2="6" y2="14" />
        <line className="in-b2" x1="12" y1="20" x2="12" y2="4" />
        <line className="in-b3" x1="18" y1="20" x2="18" y2="10" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <rect className="mn-1" x="3" y="3" width="7" height="7" rx="1.5" />
      <rect className="mn-2" x="14" y="3" width="7" height="7" rx="1.5" />
      <rect className="mn-3" x="3" y="14" width="7" height="7" rx="1.5" />
      <rect className="mn-4" x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  );
}

export default function Navbar({
  activeTab,
  onTabChange,
  onOpenAddExpense
}) {
  const { t } = useLanguage();
  const btnRefs = useRef({});
  const [sliderStyle, setSliderStyle] = useState({ x: 0, visible: false });
  const [animState, setAnimState] = useState({ id: null, tick: 0 });
  const [plusTick, setPlusTick] = useState(0);

  const items = [
    { id: 'home', label: t('home', 'Home') },
    { id: 'transactions', label: t('passbook', 'Passbook') },
    { id: 'add', label: t('add', 'Add'), isAction: true },
    { id: 'reports', label: t('insights', 'Insights') },
    { id: 'settings', label: t('menu', 'Menu') }
  ];

  const syncSlider = () => {
    if (!activeTab || activeTab === 'settings') {
      setSliderStyle((prev) => ({ ...prev, visible: false }));
      return;
    }
    const el = btnRefs.current[activeTab];
    if (!el) return;
    const x = el.offsetLeft + (el.offsetWidth - 44) / 2;
    setSliderStyle({ x, visible: true });
  };

  useLayoutEffect(() => {
    syncSlider();
  }, [activeTab]);

  useEffect(() => {
    window.addEventListener('resize', syncSlider);
    return () => window.removeEventListener('resize', syncSlider);
  }, [activeTab]);

  return (
    <div className="absolute bottom-0 left-0 right-0 z-40 px-4 pb-safe pointer-events-none lg:hidden">
      <nav
        aria-label="Mobile Navigation"
        className="relative overflow-hidden pointer-events-auto mb-2 bg-white/95 dark:bg-[#18181D]/95 backdrop-blur-xl rounded-full px-2 py-1.5 shadow-[0_14px_34px_-10px_rgba(11,18,32,0.2)] dark:shadow-[0_16px_38px_-10px_rgba(0,0,0,0.8)] border border-slate-200/80 dark:border-white/10 grid grid-cols-5 items-center"
      >
        <span
          aria-hidden="true"
          style={{
            transform: `translateX(${sliderStyle.x}px)`,
            opacity: sliderStyle.visible ? 1 : 0,
            transition: 'transform 0.34s cubic-bezier(0.34, 1.35, 0.64, 1), opacity 0.16s ease'
          }}
          className="pointer-events-none absolute top-[7px] left-0 w-11 h-11 rounded-full bg-[#0B1220] dark:bg-[#FAFAFA] z-0"
        />

        {items.map((item) => {
          const isActive = activeTab === item.id && item.id !== 'settings';

          if (item.isAction) {
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  try { navigator?.vibrate?.(10); } catch {}
                  setPlusTick((v) => v + 1);
                  onOpenAddExpense();
                }}
                aria-label="Add Transaction"
                className="relative z-10 w-11 h-11 mx-auto rounded-full bg-[#1D72B8] hover:bg-[#19629E] dark:bg-[#38BDF8] dark:hover:bg-[#0EA5E9] text-white dark:text-[#09090B] flex items-center justify-center shadow-md shadow-blue-900/30 active:scale-90 transition-transform duration-150 cursor-pointer touch-manipulation"
              >
                <span key={plusTick} className={plusTick > 0 ? 'pn-nav-plus-anim flex' : 'flex'}>
                  <NavIcon id="add" />
                </span>
              </button>
            );
          }

          const isAnimating = animState.id === item.id && animState.tick > 0;
          const animClass = isAnimating ? `pn-nav-anim-${item.id}` : '';

          return (
            <button
              key={item.id}
              ref={(node) => { btnRefs.current[item.id] = node; }}
              type="button"
              onClick={() => {
                try { navigator?.vibrate?.(8); } catch {}
                setAnimState((prev) => ({ id: item.id, tick: prev.tick + 1 }));
                onTabChange(item.id);
              }}
              aria-label={item.label}
              title={item.label}
              className={`relative z-10 w-11 h-11 mx-auto rounded-full flex items-center justify-center transition-colors duration-200 cursor-pointer active:scale-90 touch-manipulation ${
                isActive
                  ? 'text-white dark:text-[#09090B]'
                  : 'text-slate-500 hover:text-[#0B1220] dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <span key={isAnimating ? animState.tick : 'idle'} className={`flex ${animClass}`}>
                <NavIcon id={item.id} />
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
