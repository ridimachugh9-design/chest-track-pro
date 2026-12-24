import React from 'react';
import { ShieldAlert } from 'lucide-react';

export const DisclaimerBanner: React.FC<{ text: string; compact?: boolean }> = ({
  text,
  compact = false,
}) => (
  <div
    className={`rounded-xl border border-amber-400/25 bg-amber-500/8 text-amber-200/90 flex items-start gap-2.5 ${
      compact ? 'px-3 py-2 text-[11px]' : 'px-4 py-3 text-xs'
    }`}
  >
    <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
    <span className="leading-relaxed">{text}</span>
  </div>
);
