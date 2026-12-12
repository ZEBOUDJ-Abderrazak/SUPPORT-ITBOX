import React, { useState } from 'react';
import { Card, Table, Input, Select, Button, Tag, Typography, message } from 'antd';
import { ShieldCheck, Search, Download, RefreshCw, Copy } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import api from '../../services/api';
import { usePermission } from '../../hooks/usePermission';
import { Resource, Action } from '../../types';
import { ErrorState } from './ErrorState';

const { Text } = Typography;

const CATEGORY_OPTIONS = [
  { label: 'All Categories', value: 'ALL' },
  { label: 'Authentication', value: 'AUTH' },
  { label: 'Ticket Lifecycle', value: 'TICKET_LIFECYCLE' },
  { label: 'Claims', value: 'CLAIM' },
  { label: 'Releases', value: 'RELEASE' },
  { label: 'Assignments', value: 'ASSIGNMENT' },
  { label: 'Agent Level & VIP', value: 'AGENT_LEVEL' },
  { label: 'CSAT Feedback', value: 'CSAT' },
  { label: 'Billing & Payments', value: 'PAYMENT' },
  { label: 'Security Access', value: 'SECURITY_ACCESS' },
  { label: 'CSV Exports', value: 'EXPORT' },
];

export const AuditLogViewer: React.FC = () => {
  const { can } = usePermission();
  const [category, setCategory] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [search, setSearch] = useState<string>('');
  const [exporting, setExporting] = useState(false);

  const { data: logs = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['global-audit-logs', category, statusFilter, search],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.append('limit', '150');
      if (category !== 'ALL') params.append('category', category);
      if (statusFilter !== 'ALL') params.append('status', statusFilter);
      if (search.trim()) params.append('search', search.trim());
      const res = await api.get(`/admin/global-audit?${params.toString()}`);
      return Array.isArray(res.data) ? res.data : [];
    },
  });

  const handleExportCsv = async () => {
    try {
      setExporting(true);
      const params = new URLSearchParams();
      if (category !== 'ALL') params.append('category', category);
      if (statusFilter !== 'ALL') params.append('status', statusFilter);
      if (search.trim()) params.append('search', search.trim());
      const res = await api.get(`/admin/global-audit/export?${params.toString()}`, {
        responseType: 'blob',
      });
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `itbox-global-audit-${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      message.success('Audit trail CSV downloaded');
    } catch (err: any) {
      message.error(err.response?.data?.error || 'Audit export failed');
    } finally {
      setExporting(false);
    }
  };

  if (isError) {
    return <ErrorState title="Audit Trail Unavailable" onRetry={refetch} />;
  }

  const columns = [
    {
      title: 'Timestamp',
      dataIndex: 'timestamp',
      key: 'timestamp',
      width: 170,
      render: (ts: string) => (
        <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
          {new Date(ts).toLocaleString()}
        </span>
      ),
    },
    {
      title: 'Category',
      dataIndex: 'category',
      key: 'category',
      width: 140,
      render: (cat: string) => {
        const color =
          cat === 'SECURITY_ACCESS'
            ? 'red'
            : cat === 'AUTH'
            ? 'purple'
            : cat === 'PAYMENT'
            ? 'green'
            : cat === 'CSAT'
            ? 'gold'
            : 'blue';
        return <Tag color={color} className="font-mono text-[11px]">{cat}</Tag>;
      },
    },
    {
      title: 'Actor & Role',
      key: 'actor',
      width: 210,
      render: (_: any, r: any) => (
        <div className="text-xs">
          <div className="font-semibold text-slate-900 dark:text-slate-100">{r.user}</div>
          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {r.userRole} · {r.ipAddress || '127.0.0.1'}
          </div>
        </div>
      ),
    },
    {
      title: 'Action & Target',
      key: 'action',
      render: (_: any, r: any) => (
        <div className="text-xs space-y-0.5">
          <div className="font-semibold text-slate-900 dark:text-slate-100">
            {r.action} <span className="text-slate-500 dark:text-slate-400 font-normal">on {r.target}</span>
          </div>
          <div className="text-slate-600 dark:text-slate-300 line-clamp-2">{r.details}</div>
          {(r.oldValue || r.newValue) && (
            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {r.oldValue ? `prev: ${typeof r.oldValue === 'string' ? r.oldValue : JSON.stringify(r.oldValue)}` : ''}
              {r.oldValue && r.newValue ? ' → ' : ''}
              {r.newValue ? `next: ${typeof r.newValue === 'string' ? r.newValue : JSON.stringify(r.newValue)}` : ''}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Correlation ID',
      dataIndex: 'correlationId',
      key: 'correlationId',
      width: 155,
      render: (cid: string | null) =>
        cid ? (
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(cid);
              message.success('Correlation ID copied');
            }}
            className="inline-flex items-center gap-1 font-mono text-[11px] text-blue-600 dark:text-blue-400 hover:underline cursor-pointer bg-transparent border-none p-0"
          >
            <span>{cid.slice(0, 14)}</span>
            <Copy size={11} />
          </button>
        ) : (
          <Text type="secondary" className="text-[11px]">—</Text>
        ),
    },
    {
      title: 'Outcome',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: string) => (
        <Tag color={status === 'DENIED' ? 'red' : 'green'} className="font-mono text-[11px]">
          {status}
        </Tag>
      ),
    },
  ];

  return (
    <Card
      title={
        <div className="flex flex-wrap items-center justify-between gap-3 py-1">
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} className="text-blue-500" />
            <span className="font-semibold">Global Security & Operations Audit Center</span>
          </div>
          <div className="flex items-center gap-2">
            <Button size="small" icon={<RefreshCw size={13} />} onClick={() => refetch()}>
              Refresh
            </Button>
            {can(Resource.AUDIT_LOG, Action.EXPORT) && (
              <Button
                size="small"
                type="primary"
                icon={<Download size={13} />}
                loading={exporting}
                onClick={handleExportCsv}
              >
                Export CSV
              </Button>
            )}
          </div>
        </div>
      }
      styles={{ body: { padding: '1rem' } }}
    >
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <Input
          allowClear
          prefix={<Search size={14} className="text-slate-400" />}
          placeholder="Search actor, ticket, details, or correlation ID..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full sm:w-72"
        />
        <Select
          value={category}
          onChange={setCategory}
          options={CATEGORY_OPTIONS}
          className="w-full sm:w-48"
        />
        <Select
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { label: 'All Outcomes', value: 'ALL' },
            { label: 'Success Only', value: 'SUCCESS' },
            { label: 'Denied Only', value: 'DENIED' },
          ]}
          className="w-full sm:w-40"
        />
      </div>

      <Table
        dataSource={logs}
        columns={columns}
        rowKey="id"
        loading={isLoading}
        pagination={{ pageSize: 12, showSizeChanger: false }}
        scroll={{ x: 860 }}
      />
    </Card>
  );
};
