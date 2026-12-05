import { useEffect, useRef, useState } from 'react';

export function StatTile({
  label,
  value,
  hint,
  accent = false,
}: {
  label: string;
  value: number | string;
  hint?: string;
  accent?: boolean;
}) {
  return (
    <div className="surface border border-hairline rounded-tile px-5 py-4">
      <p className="label-caps">{label}</p>
      <p
        className={`font-display text-4xl mt-2 tabular ${accent ? 'text-accent' : ''}`}
      >
        {typeof value === 'number' ? <AnimatedNumber value={value} /> : value}
      </p>
      {hint && <p className="text-muted text-xs mt-1">{hint}</p>}
    </div>
  );
}

function AnimatedNumber({ value }: { value: number }) {
  const [display, setDisplay] = useState(0);
  const raf = useRef<number>(0);
  const reduced =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (reduced) {
      setDisplay(value);
      return;
    }
    const start = performance.now();
    const from = 0;
    const dur = 450;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(from + (value - from) * eased));
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [value, reduced]);

  return <>{display}</>;
}
