import { useEffect, useState } from 'react';
import { serverNow } from '../lib/serverClock';

export interface CountdownValue {
  msLeft: number;
  seconds: number;
  progress: number;
  expired: boolean;
  tenths: number;
}

export function useCountdown(endsAt: string | null | undefined, totalSeconds: number, paused = false): CountdownValue {
  const compute = (): CountdownValue => {
    const totalMs = Math.max(1, totalSeconds * 1000);
    if (paused || !endsAt) return { msLeft: 0, seconds: 0, progress: 0, expired: false, tenths: 0 };
    const msLeft = Math.max(0, new Date(endsAt).getTime() - serverNow());
    return {
      msLeft,
      seconds: Math.ceil(msLeft / 1000),
      progress: Math.max(0, Math.min(1, msLeft / totalMs)),
      expired: msLeft <= 0,
      tenths: Math.floor((msLeft % 1000) / 100),
    };
  };
  const [value, setValue] = useState<CountdownValue>(compute);
  useEffect(() => {
    setValue(compute());
    if (paused || !endsAt) return;
    const id = window.setInterval(() => {
      const next = compute();
      setValue((prev) => {
        if (prev.expired && next.expired) return prev;
        if (
          prev.seconds === next.seconds
          && prev.tenths === next.tenths
          && prev.expired === next.expired
          && Math.abs(prev.progress - next.progress) < 0.002
        ) {
          return prev;
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endsAt, paused, totalSeconds]);
  return value;
}
