"use client";
import { useEffect, useRef, useState } from "react";

/**
 * The API streams the answer in bursts of a few words. This reveals it smoothly: the more text is waiting,
 * the faster it catches up, so the effect never lags behind the real stream by more than a moment.
 */
export function useTypewriter(target: string, done: boolean): string {
  const pos = useRef(0);
  const [shown, setShown] = useState(0);
  const latest = useRef(target);
  latest.current = target;

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      const len = latest.current.length;
      const backlog = len - pos.current;
      if (backlog > 0) {
        const perSecond = Math.max(60, backlog * 5);
        pos.current = Math.min(len, pos.current + Math.max(1, Math.round((perSecond * dt) / 1000)));
        setShown(pos.current);
      }
      if (!(done && pos.current >= latest.current.length)) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [done]);   // restart the loop when the stream finishes so the tail is still revealed smoothly

  return target.slice(0, Math.min(shown, target.length));
}
