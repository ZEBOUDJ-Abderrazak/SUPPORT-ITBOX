import React, { useState } from 'react';
import { Card, Progress, Button, Tag, message } from 'antd';
import { Star, ThumbsUp, AlertTriangle, RotateCcw, Building2, UserCheck } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { usePermission } from '../../hooks/usePermission';
import { Role } from '../../types';
import { LoadingSkeleton } from './LoadingSkeleton';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { ConfirmActionDialog } from './ConfirmActionDialog';

export const CustomerSatisfactionCard: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { role } = usePermission();
  const queryClient = useQueryClient();
  const [reopenTargetId, setReopenTargetId] = useState<string | null>(null);

  const canReopen = [Role.SUPER_ADMIN, Role.ADMIN, Role.DEPT_MANAGER].includes(role);

  const { data: summary, isLoading, isError, refetch } = useQuery({
    queryKey: ['csat-summary', role],
    queryFn: async () => {
      const res = await api.get('/csat/summary');
      return res.data;
    },
  });

  const reopenMutation = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason?: string }) => {
      return api.post(`/csat/${id}/reopen`, { reason });
    },
    onSuccess: () => {
      message.success('Dissatisfied ticket reopened and logged to audit trail');
      queryClient.invalidateQueries({ queryKey: ['csat-summary'] });
      queryClient.invalidateQueries({ queryKey: ['scoped-tickets'] });
      setReopenTargetId(null);
    },
    onError: (err: any) => {
      message.error(err.response?.data?.error || 'Failed to reopen ticket');
    },
  });

  if (isLoading) return <LoadingSkeleton cards={compact ? 0 : 3} rows={3} />;
  if (isError || !summary) return <ErrorState title="CSAT Telemetry Unavailable" onRetry={refetch} />;

  const distribution = summary.distribution || { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const total = summary.totalResponses || 0;

  return (
    <div className="space-y-4">
      {/* KPI Summary Header */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card styles={{ body: { padding: '1.25rem' } }}>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Average CSAT Score</span>
            <Star size={16} className="text-amber-500 fill-amber-500" />
          </div>
          <div className="flex items-baseline gap-2 tabular-nums">
            <span className="text-3xl font-bold font-display text-slate-900 dark:text-white">
              {Number(summary.avgScore || 0).toFixed(2)}
            </span>
            <span className="text-xs text-slate-500">/ 5.00</span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {total} verified survey responses
          </div>
        </Card>

        <Card styles={{ body: { padding: '1.25rem' } }}>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Satisfaction Rate (4–5★)</span>
            <ThumbsUp size={16} className="text-emerald-500" />
          </div>
          <div className="text-3xl font-bold font-display text-emerald-600 dark:text-emerald-400 tabular-nums">
            {summary.satisfactionRate || 0}%
          </div>
          <Progress
            percent={summary.satisfactionRate || 0}
            showInfo={false}
            size="small"
            strokeColor="#10b981"
            className="mt-2"
          />
        </Card>

        <Card styles={{ body: { padding: '1.25rem' } }}>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Dissatisfied Follow-Up (≤2★)</span>
            <AlertTriangle size={16} className="text-amber-500" />
          </div>
          <div className="text-3xl font-bold font-display text-slate-900 dark:text-white tabular-nums">
            {(summary.dissatisfiedCases || []).length}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Cases flagged for quality recovery
          </div>
        </Card>
      </div>

      {/* Star Distribution & Department Breakdown */}
      <div className={`grid grid-cols-1 ${compact ? '' : 'lg:grid-cols-2'} gap-4`}>
        <Card
          title={<span className="text-sm font-semibold">Rating Distribution</span>}
          styles={{ body: { padding: '1.25rem' } }}
        >
          <div className="space-y-2.5">
            {[5, 4, 3, 2, 1].map(star => {
              const count = Number(distribution[star] || 0);
              const pct = total > 0 ? Math.round((count / total) * 100) : 0;
              return (
                <div key={star} className="flex items-center gap-3 text-xs tabular-nums">
                  <span className="w-10 font-mono font-semibold text-slate-700 dark:text-slate-300">
                    {star} ★
                  </span>
                  <div className="flex-1 h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        star >= 4 ? 'bg-emerald-500' : star === 3 ? 'bg-blue-500' : 'bg-red-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-16 text-right text-slate-500 dark:text-slate-400">
                    {count} ({pct}%)
                  </span>
                </div>
              );
            })}
          </div>
        </Card>

        {!compact && (
          <Card
            title={
              <span className="text-sm font-semibold flex items-center gap-2">
                <Building2 size={15} className="text-blue-500" />
                Department CSAT Breakdown
              </span>
            }
            styles={{ body: { padding: '1.25rem' } }}
          >
            {(summary.byDepartment || []).length === 0 ? (
              <EmptyState title="No department feedback yet" />
            ) : (
              <div className="space-y-3">
                {(summary.byDepartment || []).map((dept: any) => (
                  <div
                    key={dept.departmentId}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/60 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {dept.departmentName}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 tabular-nums">
                        {dept.responses} responses · {dept.satisfactionRate}% satisfied
                      </div>
                    </div>
                    <div className="font-mono font-bold text-sm text-amber-600 dark:text-amber-400 tabular-nums">
                      {Number(dept.avgScore || 0).toFixed(1)} ★
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}
      </div>

      {/* Agent Leaderboard & Dissatisfied Case Recovery */}
      {!compact && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card
            title={
              <span className="text-sm font-semibold flex items-center gap-2">
                <UserCheck size={15} className="text-emerald-500" />
                Agent Quality Ratings
              </span>
            }
            styles={{ body: { padding: '1.25rem' } }}
          >
            {(summary.byAgent || []).length === 0 ? (
              <EmptyState title="No agent CSAT scores recorded" />
            ) : (
              <div className="space-y-2.5">
                {(summary.byAgent || []).map((ag: any) => (
                  <div
                    key={ag.agentId}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/60 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{ag.agentName}</div>
                      <div className="text-slate-500 dark:text-slate-400 tabular-nums">
                        {ag.role} · {ag.responses} ratings · {ag.satisfactionRate}% positive
                      </div>
                    </div>
                    <Tag color={ag.avgScore >= 4 ? 'green' : ag.avgScore >= 3 ? 'blue' : 'red'}>
                      {Number(ag.avgScore || 0).toFixed(1)} / 5
                    </Tag>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card
            title={<span className="text-sm font-semibold">Dissatisfied Cases & Recovery</span>}
            styles={{ body: { padding: '1.25rem' } }}
          >
            {(summary.dissatisfiedCases || []).length === 0 ? (
              <EmptyState
                title="Zero dissatisfied cases"
                description="All rated support tickets scored 3 stars or higher."
              />
            ) : (
              <div className="space-y-3">
                {(summary.dissatisfiedCases || []).map((item: any) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/40 dark:bg-red-950/20 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {item.ticketKey} · {item.rating} ★
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {item.submittedByName}
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300 m-0">{item.comment || 'No comment provided'}</p>
                    <div className="flex items-center justify-between pt-1">
                      {item.reopened ? (
                        <Tag color="orange">Reopened for Quality Review</Tag>
                      ) : (
                        <span className="text-red-600 dark:text-red-400 font-medium">Awaiting QA review</span>
                      )}
                      {canReopen && !item.reopened && (
                        <Button
                          size="small"
                          danger
                          icon={<RotateCcw size={12} />}
                          onClick={() => setReopenTargetId(item.id)}
                        >
                          Reopen Ticket
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      <ConfirmActionDialog
        open={Boolean(reopenTargetId)}
        title="Reopen Dissatisfied Ticket"
        description="This transitions the ticket back to REOPENED status and records a quality follow-up entry in the audit log."
        confirmLabel="Reopen for Follow-Up"
        danger
        requireReason
        loading={reopenMutation.isPending}
        onCancel={() => setReopenTargetId(null)}
        onConfirm={reason => {
          if (reopenTargetId) reopenMutation.mutate({ id: reopenTargetId, reason });
        }}
      />
    </div>
  );
};
