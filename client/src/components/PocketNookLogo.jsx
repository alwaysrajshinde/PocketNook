import React from 'react';

/**
 * Official PocketNook Folded Rupee Mark.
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
      <polygon points="30,36 100,66 100,170 30,140" fill="#0F172A" />
      <g transform="translate(65, 102) skewY(22)">
        <text
          x="0"
          y="0"
          textAnchor="middle"
          dominantBaseline="central"
          fill="#FFFFFF"
          fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
          fontWeight="700"
          fontSize="56"
        >
          ₹
        </text>
      </g>
      <polygon points="100,66 170,36 170,140 100,170" fill="#0EA5E9" />
      <g transform="translate(115, 92) skewY(-22)">
        <rect x="0" y="-14" width="40" height="8.5" rx="1.5" fill="#FFFFFF" />
        <rect x="0" y="4" width="30" height="8.5" rx="1.5" fill="#FFFFFF" />
        <rect x="0" y="22" width="19" height="8.5" rx="1.5" fill="#FFFFFF" />
      </g>
    </svg>
  );
}
