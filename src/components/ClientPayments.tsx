import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card, Table, Tag, Button, Modal, Form, Select, InputNumber, Upload,
  notification, Space, Row, Col, Typography, Badge, Divider, UploadFile, Input
} from 'antd';
import {
  CreditCardOutlined, UploadOutlined, FileTextOutlined,
  DollarCircleOutlined, CheckCircleOutlined, ExclamationCircleOutlined,
  PrinterOutlined, EyeOutlined, SearchOutlined
} from '@ant-design/icons';
import api from '../services/api';
import { AuthenticatedPreviewModal } from './ui/AuthenticatedPreviewModal';

const { Title, Text, Paragraph } = Typography;

interface ClientPaymentsProps {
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

export default function ClientPayments({ darkMode = false }: ClientPaymentsProps) {
  const queryClient = useQueryClient();
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [searchText, setSearchText] = useState<string>('');

  const [payModalVisible, setPayModalVisible] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null);
  const [uploading, setUploading] = useState(false);
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [proofUrl, setProofUrl] = useState<string>('');

  const [detailsVisible, setDetailsVisible] = useState(false);
  const [previewReceipt, setPreviewReceipt] = useState<{ path: string; name?: string } | null>(null);
  const [form] = Form.useForm();

  const { data: invoices = [], isLoading } = useQuery({
    queryKey: ['client-invoices'],
    queryFn: async () => {
      const res = await api.get('/payments/invoices');
      return Array.isArray(res.data) ? res.data : [];
    },
    refetchInterval: 15000,
  });

  const { data: stats = { totalAmount: 0, paidAmount: 0, pendingAmount: 0, overdueAmount: 0, primaryCurrency: 'DZD' } } = useQuery<any>({
    queryKey: ['client-payment-stats'],
    queryFn: async () => {
      const res = await api.get('/payments/stats');
      return res.data || { totalAmount: 0, paidAmount: 0, pendingAmount: 0, overdueAmount: 0, primaryCurrency: 'DZD' };
    },
  });

  const payMutation = useMutation({
    mutationFn: async (values: any) => {
      return api.post(`/payments/invoices/${selectedInvoice.id}/pay`, {
        amount: values.amount,
        method: values.method,
        proofImage: proofUrl,
      });
    },
    onSuccess: () => {
      notification.success({ message: 'Payment Submitted', description: 'Payment proof submitted successfully.' });
      setPayModalVisible(false);
      setSelectedInvoice(null);
      setProofUrl('');
      setFileList([]);
      form.resetFields();
      queryClient.invalidateQueries({ queryKey: ['client-invoices'] });
      queryClient.invalidateQueries({ queryKey: ['client-payment-stats'] });
    },
    onError: (err: any) => {
      notification.error({ message: 'Error', description: err.response?.data?.error || 'Failed to submit payment' });
    },
  });

  const handleUpload = async ({ file, onSuccess, onError }: any) => {
    setUploading(true);
    const formData = new FormData();
    formData.append('image', file);
    try {
      const res = await api.post('/upload-image', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setProofUrl(res.data.url);
      notification.success({ message: 'Uploaded', description: 'Payment proof uploaded successfully.' });
      onSuccess(null, file);
    } catch (err: any) {
      notification.error({ message: 'Error', description: 'Failed to upload proof image' });
      onError(err);
    } finally {
      setUploading(false);
    }
  };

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
    const matchesSearch = String(inv.invoiceNumber || '').toLowerCase().includes(searchText.toLowerCase());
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
      <div>
        <Title level={3} style={{ marginBottom: 4, fontWeight: 700 }}>
          Invoices &amp; Payments
        </Title>
        <Paragraph className="text-slate-500 mb-0 text-sm">
          Submit payment receipts and track all service invoices for your organization.
        </Paragraph>
      </div>

      {/* Stats Section */}
      <Row gutter={[16, 16]}>
        {[
          { label: 'Total Amount Due', value: formatCurrency(stats.totalAmount, stats.primaryCurrency), icon: <DollarCircleOutlined />, color: '#2563eb', bg: '#eff6ff' },
          { label: 'Total Paid', value: formatCurrency(stats.paidAmount, stats.primaryCurrency), icon: <CheckCircleOutlined />, color: '#059669', bg: '#ecfdf5' },
          { label: 'Pending Payments', value: formatCurrency(stats.pendingAmount, stats.primaryCurrency), icon: <ExclamationCircleOutlined />, color: '#d97706', bg: '#fffbeb' },
          { label: 'Overdue Invoices', value: formatCurrency(stats.overdueAmount, stats.primaryCurrency), icon: <ExclamationCircleOutlined />, color: '#dc2626', bg: '#fef2f2' },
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
            placeholder="Search invoice #..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            allowClear
            style={{ width: 240 }}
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
              title: 'Amount',
              dataIndex: 'amount',
              key: 'amount',
              render: (amt: number, rec: any) => <span className="font-bold text-blue-600 tabular-nums">{formatCurrency(amt, rec.currency)}</span>,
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
                    icon={<PrinterOutlined />}
                    type="text"
                    size="small"
                    onClick={() => handlePrint(rec)}
                  >
                    Print
                  </Button>
                  {rec.status !== 'PAID' && (
                    <Button
                      type="primary"
                      size="small"
                      icon={<CreditCardOutlined />}
                      onClick={() => {
                        setSelectedInvoice(rec);
                        setPayModalVisible(true);
                        form.setFieldsValue({ amount: rec.amount });
                      }}
                      style={{ background: '#059669', borderColor: '#059669' }}
                    >
                      Pay Now
                    </Button>
                  )}
                </Space>
              ),
            },
          ]}
        />
      </Card>

      {/* Invoice Details Modal */}
      <Modal
        title="Invoice Details"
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
                <Text type="secondary">Amount Due</Text>
                <div className="text-xl font-bold text-blue-600 tabular-nums">
                  {formatCurrency(selectedInvoice.amount, selectedInvoice.currency)}
                </div>
              </Col>
              <Col span={12}>
                <Text type="secondary">Due Date</Text>
                <div className="text-base font-semibold tabular-nums">
                  {new Date(selectedInvoice.dueDate).toLocaleDateString()}
                </div>
              </Col>
              <Col span={12}>
                <Text type="secondary">Created On</Text>
                <div className="tabular-nums">{new Date(selectedInvoice.createdAt).toLocaleDateString()}</div>
              </Col>
            </Row>

            <Divider style={{ margin: '20px 0' }} />
            <Title level={5}>Payment Transactions</Title>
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
                    title: 'Proof',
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
              <Text type="secondary">No payment entries found.</Text>
            )}
          </div>
        )}
      </Modal>

      {/* Pay Invoice Modal */}
      <Modal
        title="Submit Payment Details"
        open={payModalVisible}
        onCancel={() => {
          setPayModalVisible(false);
          setSelectedInvoice(null);
          setFileList([]);
          setProofUrl('');
          form.resetFields();
        }}
        footer={null}
        destroyOnHidden
      >
        {selectedInvoice && (
          <Form form={form} layout="vertical" onFinish={payMutation.mutate}>
            <Paragraph>
              You are paying invoice <Text strong>{selectedInvoice.invoiceNumber}</Text> with total due{' '}
              <Text strong className="text-blue-600">{formatCurrency(selectedInvoice.amount, selectedInvoice.currency)}</Text>.
            </Paragraph>

            <Form.Item name="amount" label="Payment Amount" rules={[{ required: true, message: 'Please enter paid amount' }]}>
              <InputNumber style={{ width: '100%' }} min={0.01} precision={2} placeholder="e.g. 150.00" />
            </Form.Item>

            <Form.Item name="method" label="Payment Method" rules={[{ required: true, message: 'Please select a payment method' }]}>
              <Select placeholder="Select Payment Option">
                <Select.Option value="CASH">Cash Payment</Select.Option>
                <Select.Option value="BANK_TRANSFER">Bank Wire Transfer</Select.Option>
                <Select.Option value="CCP">Post Office CCP Account</Select.Option>
                <Select.Option value="BARIDIMOB">BaridiMob App Transfer</Select.Option>
              </Select>
            </Form.Item>

            <Form.Item label="Upload Payment Receipt / Proof of Transfer">
              <Upload
                customRequest={handleUpload}
                listType="picture"
                maxCount={1}
                fileList={fileList}
                onChange={({ fileList }) => setFileList(fileList)}
              >
                <Button icon={<UploadOutlined />} loading={uploading}>
                  {uploading ? 'Uploading...' : 'Select Receipt Image'}
                </Button>
              </Upload>
              {proofUrl && (
                <div className="mt-2">
                  <Badge status="success" text="Receipt image uploaded successfully." />
                </div>
              )}
            </Form.Item>

            <Space style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 24 }}>
              <Button onClick={() => setPayModalVisible(false)}>Cancel</Button>
              <Button type="primary" htmlType="submit" loading={payMutation.isPending} style={{ background: '#059669', borderColor: '#059669' }}>
                Confirm Payment Receipt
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
