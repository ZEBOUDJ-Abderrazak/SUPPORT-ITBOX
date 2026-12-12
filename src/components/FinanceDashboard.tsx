import React, { useState } from 'react';
import { Card, Table, Tag, Button, Select, Modal, message, Progress } from 'antd';
import {
  DollarSign,
  TrendingUp,
  Clock,
  AlertTriangle,
  Download,
  CheckCircle2,
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { usePermission } from '../hooks/usePermission';
import { Resource, Action } from '../types';

export const FinanceDashboard: React.FC = () => {
  const { can, role } = usePermission();
  const queryClient = useQueryClient();

  const [currency, setCurrency] = useState<'DZD' | 'USD' | 'EUR'>('DZD');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);

  const rates: Record<string, number> = {
    DZD: 1,
    USD: 0.0074,
    EUR: 0.0069,
  };

  const formatAmount = (dzdAmount: number) => {
    const converted = currency === 'DZD' ? dzdAmount : dzdAmount * rates[currency];
    return new Intl.NumberFormat('fr-DZ', {
      style: 'currency',
      currency,
      maximumFractionDigits: currency === 'DZD' ? 0 : 2,
    }).format(converted);
  };

  const { data: invoices = [], isLoading } = useQuery({
    queryKey: ['finance-invoices'],
    queryFn: async () => {
      const res = await api.get('/payments/invoices');
      return Array.isArray(res.data) ? res.data : [];
    },
  });

  const { data: stats = {} } = useQuery({
    queryKey: ['finance-stats'],
    queryFn: async () => {
      const res = await api.get('/payments/stats');
      return res.data || {};
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      return api.patch(`/payments/invoices/${id}/status`, { status });
    },
    onSuccess: () => {
      message.success('Invoice status updated successfully');
      queryClient.invalidateQueries({ queryKey: ['finance-invoices'] });
      queryClient.invalidateQueries({ queryKey: ['finance-stats'] });
      setIsInvoiceModalOpen(false);
    },
    onError: (err: any) => {
      message.error(err.response?.data?.error || 'Failed to update status');
    },
  });

  const totalInvoiced = Number(stats.totalAmount) || 0;
  const totalPaid = Number(stats.paidAmount) || 0;
  const totalPending = Number(stats.pendingAmount) || 0;
  const totalOverdue = Number(stats.overdueAmount) || 0;
  const collectionRate = totalInvoiced > 0 ? Math.round((totalPaid / totalInvoiced) * 100) : 0;

  const now = Date.now();
  const agingBuckets = {
    current: 0,
    days31to60: 0,
    days61to90: 0,
    daysOver90: 0,
  };

  invoices.forEach((inv: any) => {
    if (inv.status !== 'PAID') {
      const diffDays = Math.floor((now - new Date(inv.dueDate).getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays <= 30) agingBuckets.current += inv.amount;
      else if (diffDays <= 60) agingBuckets.days31to60 += inv.amount;
      else if (diffDays <= 90) agingBuckets.days61to90 += inv.amount;
      else agingBuckets.daysOver90 += inv.amount;
    }
  });

  const filteredInvoices = invoices.filter((inv: any) => {
    if (statusFilter !== 'ALL' && inv.status !== statusFilter) return false;
    return true;
  });

  const handleExportLedger = () => {
    const header = ['Invoice Number', 'Organization', 'Client Email', 'Due Date', 'Amount (DZD)', 'Status'];
    const escapeCell = (val: unknown) => {
      const s = String(val ?? '');
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const rows = filteredInvoices.map((inv: any) => [
      inv.invoiceNumber,
      inv.organizationName || 'Enterprise Client',
      inv.client?.email || '',
      new Date(inv.dueDate).toISOString().slice(0, 10),
      inv.amount,
      inv.status,
    ]);
    const csv = [header, ...rows].map((r) => r.map(escapeCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `itbox-financial-ledger-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    message.success('Financial ledger exported to CSV');
  };

  const columns = [
    {
      title: 'Invoice #',
      dataIndex: 'invoiceNumber',
      key: 'invoiceNumber',
      render: (text: string) => <span className="font-mono text-xs font-semibold text-blue-600">{text}</span>,
    },
    {
      title: 'Client & Organization',
      key: 'client',
      render: (_: any, record: any) => (
        <div>
          <div className="font-medium text-slate-900">{record.organizationName || 'Enterprise Client'}</div>
          <div className="text-xs text-slate-500">{record.client?.fullName || record.client?.email || 'Corporate Account'}</div>
        </div>
      ),
    },
    {
      title: 'Due Date',
      dataIndex: 'dueDate',
      key: 'dueDate',
      render: (date: string) => (
        <span className="text-xs text-slate-600 tabular-nums">
          {new Date(date).toLocaleDateString()}
        </span>
      ),
    },
    {
      title: 'Amount',
      dataIndex: 'amount',
      key: 'amount',
      render: (amt: number) => <span className="font-semibold text-slate-900 tabular-nums">{formatAmount(amt)}</span>,
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => {
        let color = 'gold';
        if (status === 'PAID') color = 'green';
        if (status === 'OVERDUE') color = 'red';
        return <Tag color={color} className="font-medium text-xs uppercase">{status}</Tag>;
      },
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_: any, record: any) => (
        <div className="flex gap-2">
          {can(Resource.INVOICE, Action.UPDATE) && record.status !== 'PAID' && (
            <Button
              size="small"
              type="primary"
              className="whitespace-nowrap"
              style={{ background: '#059669', borderColor: '#059669' }}
              onClick={() => statusMutation.mutate({ id: record.id, status: 'PAID' })}
            >
              Approve Payment
            </Button>
          )}
          <Button
            size="small"
            className="whitespace-nowrap"
            onClick={() => {
              setSelectedInvoice(record);
              setIsInvoiceModalOpen(true);
            }}
          >
            Details
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Header & Global Finance Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white border border-slate-200 p-5 rounded-xl">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg font-bold text-slate-900 tracking-tight m-0">
              Enterprise Financials & Payment Oversight
            </h2>
            <Tag color="blue" className="text-xs font-semibold">All Departments</Tag>
            <Tag color="default" className="text-xs font-mono">{role}</Tag>
          </div>
          <p className="text-xs text-slate-500 mt-1 mb-0">
            Consolidated invoices, payment confirmations, and accounts receivable aging across all departments.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs">
            <span className="text-slate-500 px-2 font-medium whitespace-nowrap">Currency:</span>
            {(['DZD', 'USD', 'EUR'] as const).map((curr) => (
              <button
                key={curr}
                type="button"
                onClick={() => setCurrency(curr)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer border-0 ${
                  currency === curr
                    ? 'bg-white text-blue-600 shadow-xs'
                    : 'bg-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {curr}
              </button>
            ))}
          </div>

          <Button
            icon={<Download size={14} />}
            className="whitespace-nowrap"
            onClick={handleExportLedger}
          >
            Export Ledger
          </Button>
        </div>
      </div>

      {/* KPI Financial Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card variant="borderless" className="bg-white border border-slate-200 rounded-xl" styles={{ body: { padding: '1.25rem' } }}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Total Billed</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <DollarSign size={16} />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">{formatAmount(totalInvoiced)}</div>
          <div className="text-xs text-slate-500 mt-1 flex items-center gap-1">
            <TrendingUp size={12} className="text-emerald-600" /> {stats.totalInvoices || invoices.length} issued invoices
          </div>
        </Card>

        <Card variant="borderless" className="bg-white border border-slate-200 rounded-xl" styles={{ body: { padding: '1.25rem' } }}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Total Collected</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 size={16} />
            </div>
          </div>
          <div className="text-2xl font-bold text-emerald-600 tabular-nums">{formatAmount(totalPaid)}</div>
          <div className="mt-2">
            <Progress percent={collectionRate} size="small" strokeColor="#059669" />
            <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">{collectionRate}% collection rate</div>
          </div>
        </Card>

        <Card variant="borderless" className="bg-white border border-slate-200 rounded-xl" styles={{ body: { padding: '1.25rem' } }}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Pending Approvals</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock size={16} />
            </div>
          </div>
          <div className="text-2xl font-bold text-amber-600 tabular-nums">{formatAmount(totalPending)}</div>
          <div className="text-xs text-slate-500 mt-1">Awaiting bank transfer / proof</div>
        </Card>

        <Card variant="borderless" className="bg-white border border-slate-200 rounded-xl" styles={{ body: { padding: '1.25rem' } }}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Overdue Outstanding</span>
            <div className="w-8 h-8 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
              <AlertTriangle size={16} />
            </div>
          </div>
          <div className="text-2xl font-bold text-red-600 tabular-nums">{formatAmount(totalOverdue)}</div>
          <div className="text-xs text-red-600 mt-1">Exceeded payment grace period</div>
        </Card>
      </div>

      {/* Aging Analysis Buckets */}
      <Card
        variant="borderless"
        className="bg-white border border-slate-200 rounded-xl"
        title={<span className="text-slate-900 font-semibold text-sm">Accounts Receivable Aging Buckets</span>}
        styles={{ body: { padding: '1.25rem' } }}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-slate-500 block mb-1">Current (0 - 30 Days)</span>
            <span className="text-base font-bold text-blue-600 tabular-nums">{formatAmount(agingBuckets.current)}</span>
            <div className="text-[11px] text-slate-500 mt-1">Within standard term</div>
          </div>
          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-slate-500 block mb-1">31 - 60 Days</span>
            <span className="text-base font-bold text-amber-600 tabular-nums">{formatAmount(agingBuckets.days31to60)}</span>
            <div className="text-[11px] text-amber-700 mt-1">Follow-up reminder sent</div>
          </div>
          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-slate-500 block mb-1">61 - 90 Days</span>
            <span className="text-base font-bold text-orange-600 tabular-nums">{formatAmount(agingBuckets.days61to90)}</span>
            <div className="text-[11px] text-orange-700 mt-1">Formal notice issued</div>
          </div>
          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-slate-500 block mb-1">90+ Days Critical</span>
            <span className="text-base font-bold text-red-600 tabular-nums">{formatAmount(agingBuckets.daysOver90)}</span>
            <div className="text-[11px] text-red-700 mt-1">Suspension review</div>
          </div>
        </div>
      </Card>

      {/* Invoices List with Filters */}
      <Card
        variant="borderless"
        className="bg-white border border-slate-200 rounded-xl"
        title={
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-900 font-semibold text-sm">Enterprise Invoices Register</span>
            <Select
              value={statusFilter}
              onChange={(v) => setStatusFilter(v)}
              className="w-36"
              size="small"
              options={[
                { label: 'All Statuses', value: 'ALL' },
                { label: 'Paid', value: 'PAID' },
                { label: 'Pending', value: 'PENDING' },
                { label: 'Overdue', value: 'OVERDUE' },
              ]}
            />
          </div>
        }
        styles={{ body: { padding: '1rem' } }}
      >
        <Table
          dataSource={Array.isArray(filteredInvoices) ? filteredInvoices : []}
          columns={columns}
          rowKey="id"
          loading={isLoading}
          pagination={{ pageSize: 8 }}
        />
      </Card>

      {/* Invoice Details Modal */}
      <Modal
        title={<span className="text-slate-900 font-semibold">Invoice Details — {selectedInvoice?.invoiceNumber}</span>}
        open={isInvoiceModalOpen}
        onCancel={() => setIsInvoiceModalOpen(false)}
        footer={[
          <Button key="close" onClick={() => setIsInvoiceModalOpen(false)}>
            Close
          </Button>,
        ]}
        destroyOnHidden
      >
        {selectedInvoice && (
          <div className="space-y-4 text-xs text-slate-700">
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Organization:</span>
                <span className="font-semibold text-slate-900">{selectedInvoice.organizationName || 'Enterprise Client'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Billed:</span>
                <span className="font-bold text-blue-600 text-sm tabular-nums">{formatAmount(selectedInvoice.amount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Status:</span>
                <Tag color={selectedInvoice.status === 'PAID' ? 'green' : selectedInvoice.status === 'OVERDUE' ? 'red' : 'gold'}>
                  {selectedInvoice.status}
                </Tag>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Due Date:</span>
                <span className="tabular-nums">{new Date(selectedInvoice.dueDate).toLocaleDateString()}</span>
              </div>
            </div>

            <div>
              <h5 className="font-semibold text-slate-900 mb-2">Recorded Payments</h5>
              {selectedInvoice.payments && selectedInvoice.payments.length > 0 ? (
                <div className="space-y-2">
                  {selectedInvoice.payments.map((p: any) => (
                    <div key={p.id} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex justify-between items-center">
                      <div>
                        <span className="font-medium text-slate-900">{p.method}</span>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {new Date(p.paidAt || p.createdAt).toLocaleString()}
                        </div>
                      </div>
                      <span className="font-bold text-emerald-600 tabular-nums">{formatAmount(p.amount)}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-slate-500 italic">No payments recorded yet for this invoice.</div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
