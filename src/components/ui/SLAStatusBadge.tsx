import React from 'react';
import { CheckCircle2, Clock, AlertTriangle, PauseCircle } from 'lucide-react';
import { SlaStatus } from '../../types';

interface SLAStatusBadgeProps {
  slaStatus?: SlaStatus | string;
  slaDeadline?: string | null;
  status?: string;
}

function formatRemaining(deadline?: string | null): string | null {
  if (!deadline) return null;
  const diffMs = new Date(deadline).getTime() - Date.now();
  const absMins = Math.round(Math.abs(diffMs) / 60000);
  if (absMins < 60) return diffMs < 0 ? `${absMins}m overdue` : `${absMins}m left`;
  const hrs = Math.round(absMins / 60);
  if (hrs < 48) return diffMs < 0 ? `${hrs}h overdue` : `${hrs}h left`;
  const days = Math.round(hrs / 24);
  return diffMs < 0 ? `${days}d overdue` : `${days}d left`;
}

export const SLAStatusBadge: React.FC<SLAStatusBadgeProps> = ({ slaStatus, slaDeadline, status }) => {
  const isClosed = ['RESOLVED', 'COMPLETED', 'CLOSED'].includes(String(status || '').toUpperCase());
  const normalized = String(slaStatus || 'WITHIN_SLA').toUpperCase();
  const remaining = !isClosed ? formatRemaining(slaDeadline) : null;

  if (normalized === 'BREACHED') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400 whitespace-nowrap tabular-nums">
        <AlertTriangle size={13} className="shrink-0" />
        <span>SLA Breached{remaining ? ` · ${remaining}` : ''}</span>
      </span>
    );
  }

  if (normalized === 'APPROACHING_DEADLINE') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap tabular-nums">
        <Clock size={13} className="shrink-0" />
        <span>At Risk{remaining ? ` · ${remaining}` : ''}</span>
      </span>
    );
  }

  if (normalized === 'PAUSED' || normalized === 'NOT_APPLICABLE') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
        <PauseCircle size={13} className="shrink-0" />
        <span>{normalized === 'PAUSED' ? 'SLA Paused' : 'N/A'}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 whitespace-nowrap tabular-nums">
      <CheckCircle2 size={13} className="shrink-0" />
      <span>Within SLA{remaining ? ` · ${remaining}` : ''}</span>
    </span>
  );
};
