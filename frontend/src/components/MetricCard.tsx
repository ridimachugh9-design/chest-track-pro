import React, { useEffect, useRef, useState } from 'react';
import { Line, LineChart, ResponsiveContainer } from 'recharts';

interface MetricCardProps {
  title: string;
  value: number | string | null | undefined;
  unit?: string;
  icon: React.ReactNode;
  accent?: 'cyan' | 'blue' | 'emerald' | 'rose' | 'amber' | 'violet';
  subtitle?: string;
  sparkData?: Array<{ v: number | null | undefined }>;
  decimals?: number;
  offlineText?: string;
}

const ACCENTS = {
  cyan: { text: 'text-cyan-300', bg: 'bg-cyan-500/12', border: 'border-cyan-400/25', stroke: '#22d3ee' },
  blue: { text: 'text-sky-300', bg: 'bg-sky-500/12', border: 'border-sky-400/25', stroke: '#38bdf8' },
  emerald: { text: 'text-emerald-300', bg: 'bg-emerald-500/12', border: 'border-emerald-400/25', stroke: '#34d399' },
  rose: { text: 'text-rose-300', bg: 'bg-rose-500/12', border: 'border-rose-400/25', stroke: '#fb7185' },
  amber: { text: 'text-amber-300', bg: 'bg-amber-500/12', border: 'border-amber-400/25', stroke: '#fbbf24' },
  violet: { text: 'text-violet-300', bg: 'bg-violet-500/12', border: 'border-violet-400/25', stroke: '#a78bfa' },
};

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  unit,
  icon,
  accent = 'cyan',
  subtitle,
  sparkData,
  decimals = 0,
  offlineText = 'No Data',
}) => {
  const palette = ACCENTS[accent];
  const isNumeric = typeof value === 'number' && Number.isFinite(value);
  const [displayNum, setDisplayNum] = useState<number | null>(isNumeric ? value : null);
  const prevRef = useRef<number | null>(isNumeric ? value : null);

  useEffect(() => {
    if (!isNumeric) {
      setDisplayNum(null);
      prevRef.current = null;
      return;
    }
    const start = prevRef.current ?? value;
    const end = value;
    const diff = end - start;
    if (Math.abs(diff) < 0.01) {
      setDisplayNum(end);
      prevRef.current = end;
      return;
    }
    const started = performance.now();
    const duration = 280;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - started) / duration);
      const eased = 1 - (1 - p) * (1 - p);
      setDisplayNum(start + diff * eased);
      if (p < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        prevRef.current = end;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, isNumeric]);

  const renderedValue = isNumeric
    ? (displayNum ?? value).toFixed(decimals)
    : typeof value === 'string' && value.length > 0
      ? value
      : '--';

  return (
    <div className="ctp-card ctp-card-interactive rounded-2xl p-4 flex flex-col justify-between min-h-[132px]">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-slate-400 tracking-wide uppercase">{title}</span>
        <div className={`w-8 h-8 rounded-xl ${palette.bg} border ${palette.border} ${palette.text} flex items-center justify-center shrink-0`}>
          {icon}
        </div>
      </div>

      <div className="flex items-end justify-between gap-2 mt-3">
        <div>
          <div className="flex items-baseline gap-1.5">
            <span className={`font-mono-num text-2xl sm:text-[28px] font-bold tracking-tight ${renderedValue === '--' ? 'text-slate-600' : 'text-white'}`}>
              {renderedValue}
            </span>
            {unit && renderedValue !== '--' && (
              <span className={`text-xs font-semibold ${palette.text}`}>{unit}</span>
            )}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 truncate">
            {renderedValue === '--' ? offlineText : subtitle || 'Live reading'}
          </div>
        </div>

        {sparkData && sparkData.length > 2 && (
          <div className="w-20 h-10 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={sparkData}>
                <Line
                  type="monotone"
                  dataKey="v"
                  stroke={palette.stroke}
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                  connectNulls={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
};
