import React from 'react';
import { TicketPriority } from '../../types';

interface TicketPriorityBadgeProps {
  priority: TicketPriority | string;
  compact?: boolean;
}

const PRIORITY_MAP: Record<
  string,
  { code: string; label: string; dot: string; text: string; bg: string; border: string }
> = {
  CRITICAL: {
    code: 'P1',
    label: 'Critical',
    dot: 'bg-red-500',
    text: 'text-red-700 dark:text-red-400',
    bg: 'bg-red-50 dark:bg-red-500/10',
    border: 'border-red-200 dark:border-red-500/30',
  },
  HIGH: {
    code: 'P2',
    label: 'High',
    dot: 'bg-amber-500',
    text: 'text-amber-700 dark:text-amber-400',
    bg: 'bg-amber-50 dark:bg-amber-500/10',
    border: 'border-amber-200 dark:border-amber-500/30',
  },
  MEDIUM: {
    code: 'P3',
    label: 'Medium',
    dot: 'bg-blue-500',
    text: 'text-blue-700 dark:text-blue-400',
    bg: 'bg-blue-50 dark:bg-blue-500/10',
    border: 'border-blue-200 dark:border-blue-500/30',
  },
  LOW: {
    code: 'P4',
    label: 'Low',
    dot: 'bg-slate-400',
    text: 'text-slate-700 dark:text-slate-300',
    bg: 'bg-slate-100 dark:bg-slate-800',
    border: 'border-slate-200 dark:border-slate-700',
  },
};

export const TicketPriorityBadge: React.FC<TicketPriorityBadgeProps> = ({ priority, compact = false }) => {
  const cfg = PRIORITY_MAP[String(priority || 'MEDIUM').toUpperCase()] || PRIORITY_MAP.MEDIUM;

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold tracking-wide whitespace-nowrap shrink-0 tabular-nums ${cfg.bg} ${cfg.border} ${cfg.text}`}
    >
      <span>{compact ? cfg.code : `${cfg.code} · ${cfg.label}`}</span>
    </span>
  );
};
