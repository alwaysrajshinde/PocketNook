import { useState, useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { Keyboard } from '@capacitor/keyboard';

/**
 * Tracks soft-keyboard height without resizing the Android WebView window,
 * eliminating white-flash voids and layout thrash when opening/switching keyboards.
 */
export default function useKeyboardHeight(enabled = true) {
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setKeyboardHeight(0);
      return undefined;
    }

    let handles = [];
    let cancelled = false;

    if (Capacitor.isNativePlatform()) {
      Promise.all([
        Keyboard.addListener('keyboardWillShow', (info) => {
          if (!cancelled) setKeyboardHeight(Math.max(0, Number(info?.keyboardHeight) || 0));
        }),
        Keyboard.addListener('keyboardDidShow', (info) => {
          if (!cancelled) setKeyboardHeight(Math.max(0, Number(info?.keyboardHeight) || 0));
        }),
        Keyboard.addListener('keyboardWillHide', () => {
          if (!cancelled) setKeyboardHeight(0);
        }),
        Keyboard.addListener('keyboardDidHide', () => {
          if (!cancelled) setKeyboardHeight(0);
        })
      ])
        .then((res) => {
          if (cancelled) {
            res.forEach((h) => h?.remove?.());
          } else {
            handles = res;
          }
        })
        .catch(() => {});

      return () => {
        cancelled = true;
        handles.forEach((h) => h?.remove?.());
      };
    }

    if (typeof window !== 'undefined' && window.visualViewport) {
      const onViewportResize = () => {
        const diff = window.innerHeight - window.visualViewport.height;
        setKeyboardHeight(diff > 100 ? Math.round(diff) : 0);
      };
      onViewportResize();
      window.visualViewport.addEventListener('resize', onViewportResize);
      return () => {
        window.visualViewport?.removeEventListener('resize', onViewportResize);
      };
    }

    return undefined;
  }, [enabled]);

  return keyboardHeight;
}
