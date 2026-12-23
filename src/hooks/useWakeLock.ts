import { useEffect, useRef, useState } from 'react';

export interface UseWakeLockResult {
  supported: boolean;
  active: boolean;
  error: string | null;
}

/**
 * Keeps the tablet/phone screen awake during live performance using the
 * Screen Wake Lock API, automatically re-acquiring when the tab returns to foreground.
 */
export function useWakeLock(enabled = true): UseWakeLockResult {
  const supported =
    typeof navigator !== 'undefined' &&
    'wakeLock' in navigator &&
    typeof navigator.wakeLock?.request === 'function';

  const [active, setActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sentinelRef = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    if (!supported || !enabled) {
      if (sentinelRef.current && !sentinelRef.current.released) {
        sentinelRef.current.release().catch(() => {});
        sentinelRef.current = null;
      }
      setActive(false);
      return;
    }

    let cancelled = false;

    const handleRelease = () => {
      if (!cancelled) {
        setActive(false);
      }
    };

    const requestLock = async () => {
      if (cancelled || document.visibilityState !== 'visible') return;
      try {
        const sentinel = await navigator.wakeLock.request('screen');

        if (cancelled) {
          await sentinel.release().catch(() => {});
          return;
        }

        sentinelRef.current = sentinel;
        sentinel.addEventListener('release', handleRelease);
        setActive(true);
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setActive(false);
          setError(err instanceof Error ? err.message : 'Wake lock unavailable');
        }
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void requestLock();
      }
    };

    void requestLock();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      const sentinel = sentinelRef.current;
      sentinelRef.current = null;
      if (sentinel) {
        sentinel.removeEventListener('release', handleRelease);
        if (!sentinel.released) {
          sentinel.release().catch(() => {});
        }
      }
      setActive(false);
    };
  }, [supported, enabled]);

  return { supported, active, error };
}
