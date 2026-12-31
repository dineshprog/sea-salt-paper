import { useEffect, useRef, useState } from 'react';
import { Timer } from 'lucide-react';
import { playSound } from '../sound';

interface BlitzClockProps {
  deadlineAt: number | null;
  totalSeconds: number;
  playAudio?: boolean;
  compact?: boolean;
}

export function BlitzClock({
  deadlineAt,
  totalSeconds,
  playAudio = false,
  compact = false,
}: BlitzClockProps) {
  const [remainingMs, setRemainingMs] = useState(() =>
    deadlineAt ? Math.max(0, deadlineAt - Date.now()) : 0
  );
  const lastTickSecRef = useRef<number | null>(null);

  useEffect(() => {
    lastTickSecRef.current = null;
    if (!deadlineAt) {
      setRemainingMs(0);
      return;
    }

    const update = () => {
      const rem = Math.max(0, deadlineAt - Date.now());
      setRemainingMs(rem);
      const sec = Math.ceil(rem / 1000);
      if (playAudio && sec >= 1 && sec <= 5 && lastTickSecRef.current !== sec) {
        lastTickSecRef.current = sec;
        playSound('blitz_tick');
      }
    };

    update();
    const id = window.setInterval(update, 150);
    return () => window.clearInterval(id);
  }, [deadlineAt, playAudio]);

  if (!deadlineAt || totalSeconds <= 0) return null;

  const secondsLeft = Math.ceil(remainingMs / 1000);
  const pct = Math.min(100, Math.max(0, (remainingMs / (totalSeconds * 1000)) * 100));
  const isUrgent = secondsLeft <= 5;

  return (
    <div
      aria-live={isUrgent ? 'assertive' : 'off'}
      className={`inline-flex items-center gap-2 rounded-2xl border px-3 py-1.5 font-display font-bold shadow transition ${
        isUrgent
          ? 'animate-pulse-gentle border-rose-300 bg-rose-600/90 text-white shadow-[0_0_20px_rgba(244,63,94,0.65)]'
          : 'border-amber-300/50 bg-slate-950/60 text-amber-200'
      } ${compact ? 'text-xs' : 'text-sm'}`}
    >
      <Timer className={compact ? 'h-3.5 w-3.5 shrink-0' : 'h-4 w-4 shrink-0'} />
      <span className="tabular-nums min-w-[2.2ch] text-center">{secondsLeft}s</span>
      <span
        aria-hidden="true"
        className={`${compact ? 'w-12' : 'w-20'} h-1.5 overflow-hidden rounded-full bg-white/20`}
      >
        <span
          className={`block h-full rounded-full transition-all duration-150 ${
            isUrgent ? 'bg-white' : 'bg-amber-300'
          }`}
          style={{ width: `${pct}%` }}
        />
      </span>
    </div>
  );
}
