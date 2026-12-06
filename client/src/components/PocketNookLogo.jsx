import React from 'react';

/**
 * Official PocketNook Lotus Emblem matching the WelcomeGreetingOverlay animation.
 */
export default function PocketNookLogo({ className = 'w-5 h-5', size }) {
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      className={`fill-current ${className}`}
      aria-hidden="true"
    >
      <path d="M16 4 C17 10 22 13 22 17 C22 21 19 24 16 26 C13 24 10 21 10 17 C10 13 15 10 16 4 Z" opacity="0.95" />
      <path d="M16 26 C20 24 26 21 27 15 C28 10 24 8 20 10 C18 12 17 15 16 19 C15 15 14 12 12 10 C8 8 4 10 5 15 C6 21 12 24 16 26 Z" opacity="0.75" />
    </svg>
  );
}
