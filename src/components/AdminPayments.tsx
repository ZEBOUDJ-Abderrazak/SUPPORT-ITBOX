import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card, Table, Tag, Button, Modal, Form, Select, InputNumber, DatePicker,
  notification, Space, Row, Col, Typography, Divider, Input
} from 'antd';
import {
  PlusOutlined, FileTextOutlined, DollarCircleOutlined, CheckCircleOutlined,
  ExclamationCircleOutlined, PrinterOutlined, EyeOutlined, SearchOutlined, EditOutlined
} from '@ant-design/icons';
import api from '../services/api';
import { AuthenticatedPreviewModal } from './ui/AuthenticatedPreviewModal';

const { Title, Text, Paragraph } = Typography;

interface AdminPaymentsProps {
  darkMode?: boolean;
}

const escapeHtml = (str: string) =>
  String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const formatCurrency = (amount: number | string | undefined, currency = 'DZD') => {
  const num = Number(amount || 0);
  const code = (currency || 'DZD').toUpperCase();
  if (code === 'MIXED') {
    return `${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (Multi)`;
  }
  return `${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${code}`;
};

export default function AdminPayments({ darkMode = false }: AdminPaymentsProps) {
  const queryClient = useQueryClient();
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [searchText, setSearchText] = useState<string>('');

  const [createInvoiceOpen, setCreateInvoiceOpen] = useState(false);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null);
  const [detailsVisible, setDetailsVisible] = useState(false);
  const [previewReceipt, setPreviewReceipt] = useState<{ path: string; name?: string } | null>(null);

  const [createForm] = Form.useForm();
  const [statusForm] = Form.useForm();

  const { data: invoices = [], isLoading } = useQuery({
    queryKey: ['admin-invoices'],
    queryFn: async () => {
      const res = await api.get('/payments/invoices');
      return Array.isArray(res.data) ? res.data : [];
    },
    refetchInterval: 15000,
  });

  const { data: stats = { totalAmount: 0, paidAmount: 0, pendingAmount: 0, overdueAmount: 0, primaryCurrency: 'DZD', byCurrency: {} } } = useQuery<any>({
    queryKey: ['admin-payment-stats'],
    queryFn: async () => {
      const res = await api.get('/payments/stats');
      return res.data || { totalAmount: 0, paidAmount: 0, pendingAmount: 0, overdueAmount: 0, primaryCurrency: 'DZD', byCurrency: {} };
    },
  });

  const { data: users = [] } = useQuery({
    queryKey: ['payments-users-list'],
    queryFn: async () => {
      try {
        const res = await api.get('/users');
        return Array.isArray(res.data) ? res.data : [];
      } catch {
        return [];
      }
    },
  });

  const clients = users.filter((u: any) =>
    ['USER', 'CLIENT_USER', 'CLIENT_ADMIN'].includes(u.role)
  );

  const createInvoiceMutation = useMutation({
    mutationFn: async (values: any) => {
      return api.post('/payments/invoices', {
        amount: values.amount,
        currency: values.currency || 'DZD',
        clientId: values.clientId,
        dueDate: values.dueDate.toISOString(),
      });
    },
    onSuccess: () => {
      notification.success({ message: 'Invoice Created', description: 'Invoice created successfully.' });
      setCreateInvoiceOpen(false);
      createForm.resetFields();
      queryClient.invalidateQueries({ queryKey: ['admin-invoices'] });
      queryClient.invalidateQueries({ queryKey: ['admin-payment-stats'] });
    },
    onError: (err: any) => {
      notification.error({ message: 'Error', description: err.response?.data?.error || 'Failed to create invoice' });
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: async (values: any) => {
      return api.patch(`/payments/invoices/${selectedInvoice.id}/status`, {
        status: values.status,
      });
    },
    onSuccess: () => {
      notification.success({ message: 'Status Updated', description: 'Invoice status updated successfully.' });
      setStatusModalOpen(false);
      setSelectedInvoice(null);
      statusForm.resetFields();
      queryClient.invalidateQueries({ queryKey: ['admin-invoices'] });
      queryClient.invalidateQueries({ queryKey: ['admin-payment-stats'] });
    },
    onError: (err: any) => {
      notification.error({ message: 'Error', description: err.response?.data?.error || 'Failed to update status' });
    },
  });

  const cardStyle = {
    background: darkMode ? '#0f172a' : '#ffffff',
    border: darkMode ? '1px solid #1e293b' : '1px solid #e2e8f0',
    borderRadius: 12,
  };

  const statusConfig: Record<string, { color: string; label: string }> = {
    PAID: { color: 'green', label: 'Paid' },
    PENDING: { color: 'gold', label: 'Pending' },
    OVERDUE: { color: 'red', label: 'Overdue' },
  };

  const filteredInvoices = invoices.filter((inv: any) => {
    const matchesStatus = filterStatus === 'ALL' || inv.status === filterStatus;
    const q = searchText.toLowerCase();
    const matchesSearch =
      String(inv.invoiceNumber || '').toLowerCase().includes(q) ||
      String(inv.client?.fullName || '').toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const handlePrint = (inv: any) => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      iframe.remove();
      return;
    }

    const html = `
      <!doctype html>
      <html>
        <head>
          <title>Invoice ${escapeHtml(inv.invoiceNumber)}</title>
          <style>
            body { font-family: 'DM Sans', system-ui, sans-serif; padding: 40px; color: #0f172a; }
            .header { display: flex; justify-content: space-between; border-bottom: 1px solid #e2e8f0; padding-bottom: 20px; }
            .company { font-size: 22px; font-weight: 800; color: #2563eb; }
            .meta { display: flex; justify-content: space-between; margin: 28px 0 36px; font-size: 14px; }
            table { width: 100%; border-collapse: collapse; }
            th { background: #f8fafc; border-bottom: 1px solid #e2e8f0; padding: 12px; text-align: left; font-size: 12px; }
            td { border-bottom: 1px solid #e2e8f0; padding: 12px; font-size: 14px; }
            .total { text-align: right; margin-top: 24px; font-size: 18px; font-weight: 700; }
            .footer { text-align: center; margin-top: 48px; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 16px; }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <div class="company">ITBOX SUPPORT PRO</div>
              <div style="font-size:12px;color:#64748b;margin-top:4px;">Enterprise IT &amp; OT Support</div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:20px;font-weight:700;">INVOICE</div>
              <div style="font-size:14px;font-weight:600;color:#2563eb;margin-top:4px;">${escapeHtml(inv.invoiceNumber)}</div>
            </div>
          </div>
          <div class="meta">
            <div>
              <div style="font-weight:700;margin-bottom:6px;">BILL TO</div>
              <div><strong>${escapeHtml(inv.client?.fullName || 'Client Account')}</strong></div>
              <div>${escapeHtml(inv.client?.email || '')}</div>
            </div>
            <div style="text-align:right;">
              <div><strong>Issued:</strong> ${new Date(inv.createdAt).toLocaleDateString()}</div>
              <div><strong>Due:</strong> ${new Date(inv.dueDate).toLocaleDateString()}</div>
              <div><strong>Status:</strong> ${escapeHtml(inv.status)}</div>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Description</th>
                <th style="text-align:right;">Tax</th>
                <th style="text-align:right;">Total</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Enterprise IT/OT Support SLA Services</td>
                <td style="text-align:right;">0.0%</td>
                <td style="text-align:right;"><strong>${escapeHtml(formatCurrency(inv.amount, inv.currency))}</strong></td>
              </tr>
            </tbody>
          </table>
          <div class="total">Total Due: ${escapeHtml(formatCurrency(inv.amount, inv.currency))}</div>
          <div class="footer">ITBOX Support Pro · Enterprise Service Billing</div>
        </body>
      </html>
    `;

    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => iframe.remove(), 1000);
    }, 150);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Title level={3} style={{ margin: 0, fontWeight: 700 }}>
            Financial Management Portal
          </Title>
          <Paragraph className="text-slate-500 mt-1 mb-0 text-sm">
            Track payments, verify transfer receipts, and manage client invoices across departments.
          </Paragraph>
        </div>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => setCreateInvoiceOpen(true)}
          className="whitespace-nowrap"
          style={{ background: '#2563eb', borderColor: '#2563eb' }}
        >
          Create Client Invoice
        </Button>
      </div>

      {/* Stats Section */}
      <Row gutter={[16, 16]}>
        {[
          { label: 'Total Invoiced', value: formatCurrency(stats.totalAmount, stats.primaryCurrency), icon: <DollarCircleOutlined />, color: '#2563eb', bg: '#eff6ff' },
          { label: 'Confirmed Paid', value: formatCurrency(stats.paidAmount, stats.primaryCurrency), icon: <CheckCircleOutlined />, color: '#059669', bg: '#ecfdf5' },
          { label: 'Pending Approval', value: formatCurrency(stats.pendingAmount, stats.primaryCurrency), icon: <ExclamationCircleOutlined />, color: '#d97706', bg: '#fffbeb' },
          { label: 'Overdue', value: formatCurrency(stats.overdueAmount, stats.primaryCurrency), icon: <ExclamationCircleOutlined />, color: '#dc2626', bg: '#fef2f2' },
        ].map((s) => (
          <Col xs={24} sm={12} md={6} key={s.label}>
            <Card variant="borderless" style={cardStyle}>
              <Space align="center" size={14}>
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 10,
                    background: s.bg,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 20,
                    color: s.color,
                  }}
                >
                  {s.icon}
                </div>
                <div>
                  <Text type="secondary" style={{ fontSize: 12, fontWeight: 500 }}>
                    {s.label}
                  </Text>
                  <div className="tabular-nums text-lg font-bold text-slate-900 mt-0.5">{s.value}</div>
                </div>
              </Space>
            </Card>
          </Col>
        ))}
      </Row>
      {stats.primaryCurrency === 'MIXED' && stats.byCurrency && Object.keys(stats.byCurrency).length > 1 && (
        <div className="flex flex-wrap gap-3 text-xs text-slate-600 bg-white border border-slate-200 rounded-lg px-4 py-2.5">
          <span className="font-semibold text-slate-800">Currency Breakdown:</span>
          {Object.entries(stats.byCurrency).map(([cur, vals]: [string, any]) => (
            <span key={cur} className="tabular-nums">
              {cur}: {formatCurrency(vals.totalAmount, cur)} (Paid {formatCurrency(vals.paidAmount, cur)})
            </span>
          ))}
        </div>
      )}

      {/* Main Filter & Table Card */}
      <Card style={cardStyle} variant="borderless">
        <div className="flex flex-wrap justify-between items-center gap-4 mb-5">
          <Space size={8} wrap>
            <span className="font-semibold text-xs text-slate-500">Status:</span>
            {['ALL', 'PENDING', 'PAID', 'OVERDUE'].map((status) => (
              <Button
                key={status}
                size="small"
                type={filterStatus === status ? 'primary' : 'default'}
                onClick={() => setFilterStatus(status)}
              >
                {status}
              </Button>
            ))}
          </Space>
          <Input
            prefix={<SearchOutlined className="text-slate-400" />}
            placeholder="Search invoice or client..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            allowClear
            style={{ width: 260 }}
          />
        </div>

        <Table
          loading={isLoading}
          dataSource={Array.isArray(filteredInvoices) ? filteredInvoices : []}
          rowKey="id"
          pagination={{ pageSize: 8 }}
          columns={[
            {
              title: 'Invoice Number',
              dataIndex: 'invoiceNumber',
              key: 'invoiceNumber',
              render: (txt) => (
                <Space>
                  <FileTextOutlined className="text-blue-600" />
                  <Text className="font-mono font-semibold text-slate-900">{txt}</Text>
                </Space>
              ),
            },
            {
              title: 'Client Account',
              dataIndex: 'client',
              key: 'client',
              render: (c) => (
                <div>
                  <div className="font-semibold text-slate-900">{c?.fullName || 'Client'}</div>
                  <Text type="secondary" style={{ fontSize: 12 }}>{c?.email}</Text>
                </div>
              ),
            },
            {
              title: 'Amount',
              dataIndex: 'amount',
              key: 'amount',
              render: (amt: number, rec: any) => (
                <span className="font-bold text-blue-600 tabular-nums">
                  {formatCurrency(amt, rec.currency)}
                </span>
              ),
            },
            {
              title: 'Status',
              dataIndex: 'status',
              key: 'status',
              render: (status: string) => (
                <Tag color={statusConfig[status]?.color || 'blue'}>
                  {statusConfig[status]?.label || status}
                </Tag>
              ),
            },
            {
              title: 'Due Date',
              dataIndex: 'dueDate',
              key: 'dueDate',
              render: (date: string) => <span className="tabular-nums text-slate-600">{new Date(date).toLocaleDateString()}</span>,
            },
            {
              title: 'Actions',
              key: 'actions',
              render: (_: any, rec: any) => (
                <Space>
                  <Button
                    icon={<EyeOutlined />}
                    type="text"
                    size="small"
                    onClick={() => {
                      setSelectedInvoice(rec);
                      setDetailsVisible(true);
                    }}
                  >
                    Details
                  </Button>
                  <Button
                    icon={<EditOutlined />}
                    type="text"
                    size="small"
                    onClick={() => {
                      setSelectedInvoice(rec);
                      setStatusModalOpen(true);
                      statusForm.setFieldsValue({ status: rec.status });
                    }}
                  >
                    Manage
                  </Button>
                  <Button
                    icon={<PrinterOutlined />}
                    type="text"
                    size="small"
                    onClick={() => handlePrint(rec)}
                  >
                    Print
                  </Button>
                </Space>
              ),
            },
          ]}
        />
      </Card>

      {/* View Details Modal */}
      <Modal
        title="Invoice & Payment Details"
        open={detailsVisible}
        onCancel={() => {
          setDetailsVisible(false);
          setSelectedInvoice(null);
        }}
        footer={null}
        destroyOnHidden
      >
        {selectedInvoice && (
          <div>
            <div className="flex justify-between items-center mb-4">
              <Title level={4} style={{ margin: 0 }}>Invoice {selectedInvoice.invoiceNumber}</Title>
              <Tag color={statusConfig[selectedInvoice.status]?.color}>{selectedInvoice.status}</Tag>
            </div>
            <Divider style={{ margin: '12px 0' }} />
            <Row gutter={[16, 16]}>
              <Col span={12}>
                <Text type="secondary">Client Full Name</Text>
                <div className="text-base font-bold text-slate-900">{selectedInvoice.client?.fullName || 'Client'}</div>
                <Text type="secondary" style={{ fontSize: 12 }}>{selectedInvoice.client?.email}</Text>
              </Col>
              <Col span={12}>
                <Text type="secondary">Amount Due</Text>
                <div className="text-xl font-bold text-blue-600 tabular-nums">
                  {formatCurrency(selectedInvoice.amount, selectedInvoice.currency)}
                </div>
              </Col>
              <Col span={12}>
                <Text type="secondary">Due Date</Text>
                <div className="font-semibold tabular-nums">{new Date(selectedInvoice.dueDate).toLocaleDateString()}</div>
              </Col>
              <Col span={12}>
                <Text type="secondary">Generated At</Text>
                <div className="tabular-nums">{new Date(selectedInvoice.createdAt).toLocaleString()}</div>
              </Col>
            </Row>

            <Divider style={{ margin: '20px 0' }} />
            <Title level={5}>Payment Audit Trail & Receipts</Title>
            {selectedInvoice.payments && selectedInvoice.payments.length > 0 ? (
              <Table
                dataSource={selectedInvoice.payments}
                rowKey="id"
                pagination={false}
                size="small"
                columns={[
                  { title: 'Date', dataIndex: 'createdAt', render: (d) => new Date(d).toLocaleDateString() },
                  { title: 'Method', dataIndex: 'method', render: (m) => <Tag color="blue">{m}</Tag> },
                  { title: 'Paid', dataIndex: 'amount', render: (a) => <span className="font-semibold tabular-nums">{formatCurrency(a, selectedInvoice.currency)}</span> },
                  {
                    title: 'Proof Receipt',
                    dataIndex: 'proofImage',
                    render: (img) =>
                      img ? (
                        <Button
                          type="link"
                          size="small"
                          style={{ padding: 0, fontWeight: 600 }}
                          onClick={() => setPreviewReceipt({ path: img, name: `Receipt-${selectedInvoice.invoiceNumber}` })}
                        >
                          View Receipt
                        </Button>
                      ) : (
                        'None'
                      ),
                  },
                ]}
              />
            ) : (
              <Text type="secondary">No payments registered for this invoice.</Text>
            )}
          </div>
        )}
      </Modal>

      {/* Create Invoice Modal */}
      <Modal
        title="Create Invoice for Client"
        open={createInvoiceOpen}
        onCancel={() => {
          setCreateInvoiceOpen(false);
          createForm.resetFields();
        }}
        footer={null}
        destroyOnHidden
      >
        <Form form={createForm} layout="vertical" onFinish={createInvoiceMutation.mutate}>
          <Form.Item name="clientId" label="Target Client Account" rules={[{ required: true, message: 'Please select a client account' }]}>
            <Select placeholder="Select Client Account" showSearch optionFilterProp="children">
              {clients.map((c: any) => (
                <Select.Option key={c.id} value={c.id}>
                  {c.fullName || 'Client'} ({c.email})
                </Select.Option>
              ))}
            </Select>
          </Form.Item>

          <Row gutter={12}>
            <Col span={15}>
              <Form.Item name="amount" label="Invoice Amount" rules={[{ required: true, message: 'Please enter total amount' }]}>
                <InputNumber style={{ width: '100%' }} min={0.01} precision={2} placeholder="e.g. 500.00" />
              </Form.Item>
            </Col>
            <Col span={9}>
              <Form.Item name="currency" label="Currency" initialValue="DZD">
                <Select>
                  <Select.Option value="DZD">DZD</Select.Option>
                  <Select.Option value="USD">USD</Select.Option>
                  <Select.Option value="EUR">EUR</Select.Option>
                  <Select.Option value="GBP">GBP</Select.Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="dueDate" label="Due Date" rules={[{ required: true, message: 'Please specify the payment due date' }]}>
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>

          <Space style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 24 }}>
            <Button onClick={() => setCreateInvoiceOpen(false)}>Cancel</Button>
            <Button type="primary" htmlType="submit" loading={createInvoiceMutation.isPending}>
              Create Invoice
            </Button>
          </Space>
        </Form>
      </Modal>

      {/* Edit Invoice Status Modal */}
      <Modal
        title="Invoice Status Operation"
        open={statusModalOpen}
        onCancel={() => {
          setStatusModalOpen(false);
          setSelectedInvoice(null);
          statusForm.resetFields();
        }}
        footer={null}
        destroyOnHidden
      >
        {selectedInvoice && (
          <Form form={statusForm} layout="vertical" onFinish={updateStatusMutation.mutate}>
            <Paragraph>
              Manage billing state of invoice <Text strong>{selectedInvoice.invoiceNumber}</Text> billed to{' '}
              <Text strong>{selectedInvoice.client?.fullName || 'Client'}</Text>.
            </Paragraph>

            <Form.Item name="status" label="Billing Status" rules={[{ required: true }]}>
              <Select>
                <Select.Option value="PENDING">Pending Payment</Select.Option>
                <Select.Option value="PAID">Paid / Confirmed</Select.Option>
                <Select.Option value="OVERDUE">Overdue / Delinquent</Select.Option>
              </Select>
            </Form.Item>

            <Space style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 24 }}>
              <Button onClick={() => setStatusModalOpen(false)}>Cancel</Button>
              <Button type="primary" htmlType="submit" loading={updateStatusMutation.isPending}>
                Save Status
              </Button>
            </Space>
          </Form>
        )}
      </Modal>

      <AuthenticatedPreviewModal
        open={!!previewReceipt}
        filePath={previewReceipt?.path || null}
        fileName={previewReceipt?.name}
        onClose={() => setPreviewReceipt(null)}
      />
    </div>
  );
}
