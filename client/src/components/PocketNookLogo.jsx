import React from 'react';

/**
 * Official PocketNook Full-Area Expense Ledger & Rupee Coin Logo.
 */
export default function PocketNookLogo({ className = 'w-5 h-5', size }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 200 200"
      width={size}
      height={size}
      fill="none"
      className={className}
      role="img"
      aria-label="PocketNook Icon"
    >
      <defs>
        <linearGradient id="pnBg1" x1="0" y1="0" x2="200" y2="200" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1D72B8" />
          <stop offset="100%" stopColor="#0B1E3D" />
        </linearGradient>
        <linearGradient id="pnCoin1" x1="114" y1="26" x2="178" y2="90" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7DD3FC" />
          <stop offset="100%" stopColor="#0EA5E9" />
        </linearGradient>
      </defs>
      <rect width="200" height="200" rx="44" fill="url(#pnBg1)" />
      <rect x="34" y="42" width="114" height="126" rx="24" fill="#0F172A" stroke="#38BDF8" strokeWidth="5" />
      <rect x="48" y="62" width="10" height="86" rx="5" fill="#1D72B8" />
      <rect x="70" y="72" width="58" height="11" rx="5.5" fill="#FFFFFF" />
      <rect x="70" y="97" width="42" height="11" rx="5.5" fill="#38BDF8" />
      <rect x="70" y="122" width="52" height="11" rx="5.5" fill="#FFFFFF" fillOpacity="0.72" />
      <circle cx="144" cy="56" r="34" fill="url(#pnCoin1)" stroke="#FFFFFF" strokeWidth="5" />
      <path
        d="M132 41 H156 M132 51 H153 M143 41 C150 41 153 45 153 50 C153 56 148 59 141 59 H134 L152 74"
        stroke="#FFFFFF"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
