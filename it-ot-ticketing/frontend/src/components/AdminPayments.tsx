import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card, Table, Tag, Button, Modal, Form, Select, InputNumber, DatePicker,
  notification, Space, Row, Col, Typography, Badge, Divider
} from 'antd';
import {
  CreditCardOutlined, PlusOutlined, FileTextOutlined,
  DollarCircleOutlined, CheckCircleOutlined, ExclamationCircleOutlined,
  PrinterOutlined, EyeOutlined, SearchOutlined, EditOutlined
} from '@ant-design/icons';
import api from '../services/api';

const { Title, Text, Paragraph } = Typography;

interface AdminPaymentsProps {
  darkMode?: boolean;
}

export default function AdminPayments({ darkMode = true }: AdminPaymentsProps) {
  const queryClient = useQueryClient();
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [searchText, setSearchText] = useState<string>('');
  
  const [createInvoiceOpen, setCreateInvoiceOpen] = useState(false);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null);
  const [detailsVisible, setDetailsVisible] = useState(false);
  const [printInvoice, setPrintInvoice] = useState<any>(null);

  const [createForm] = Form.useForm();
  const [statusForm] = Form.useForm();

  // Fetch Invoices (Admin sees all)
  const { data: invoices = [], isLoading } = useQuery({
    queryKey: ['admin-invoices'],
    queryFn: async () => (await api.get('/payments/invoices')).data,
    refetchInterval: 15000
  });

  // Fetch Stats (Admin sees system-wide)
  const { data: stats = { totalAmount: 0, paidAmount: 0, pendingAmount: 0, overdueAmount: 0 } } = useQuery({
    queryKey: ['admin-payment-stats'],
    queryFn: async () => (await api.get('/payments/stats')).data
  });

  // Fetch Users (for Invoice creation client selection)
  const { data: users = [] } = useQuery({
    queryKey: ['admin-users-list'],
    queryFn: async () => (await api.get('/admin/users')).data
  });

  const clients = users.filter((u: any) => u.role === 'USER');

  // Create Invoice Mutation
  const createInvoiceMutation = useMutation({
    mutationFn: async (values: any) => {
      return api.post('/payments/invoices', {
        amount: values.amount,
        clientId: values.clientId,
        dueDate: values.dueDate.toISOString()
      });
    },
    onSuccess: () => {
      notification.success({ message: 'Success', description: 'Invoice created successfully' });
      setCreateInvoiceOpen(false);
      createForm.resetFields();
      queryClient.invalidateQueries({ queryKey: ['admin-invoices'] });
      queryClient.invalidateQueries({ queryKey: ['admin-payment-stats'] });
    },
    onError: (err: any) => {
      notification.error({ message: 'Error', description: err.response?.data?.error || 'Failed to create invoice' });
    }
  });

  // Update Status Mutation
  const updateStatusMutation = useMutation({
    mutationFn: async (values: any) => {
      return api.patch(`/payments/invoices/${selectedInvoice.id}/status`, {
        status: values.status
      });
    },
    onSuccess: () => {
      notification.success({ message: 'Success', description: 'Invoice status updated successfully' });
      setStatusModalOpen(false);
      setSelectedInvoice(null);
      statusForm.resetFields();
      queryClient.invalidateQueries({ queryKey: ['admin-invoices'] });
      queryClient.invalidateQueries({ queryKey: ['admin-payment-stats'] });
    },
    onError: (err: any) => {
      notification.error({ message: 'Error', description: err.response?.data?.error || 'Failed to update status' });
    }
  });

  // Glassmorphism card styles
  const glassCardStyle = {
    background: darkMode ? 'rgba(30, 41, 59, 0.45)' : 'rgba(255, 255, 255, 0.85)',
    backdropFilter: 'blur(16px)',
    border: darkMode ? '1px solid rgba(255, 255, 255, 0.08)' : '1px solid rgba(0, 0, 0, 0.06)',
    borderRadius: 16,
    boxShadow: darkMode ? '0 12px 30px rgba(0, 0, 0, 0.25)' : '0 10px 25px rgba(0, 0, 0, 0.04)',
    transition: 'all 0.3s ease'
  };

  const statusConfig: Record<string, { color: string; label: string }> = {
    PAID: { color: 'green', label: 'Paid' },
    PENDING: { color: 'gold', label: 'Pending' },
    OVERDUE: { color: 'red', label: 'Overdue' }
  };

  const filteredInvoices = invoices.filter((inv: any) => {
    const matchesStatus = filterStatus === 'ALL' || inv.status === filterStatus;
    const matchesSearch = inv.invoiceNumber.toLowerCase().includes(searchText.toLowerCase()) ||
      (inv.client?.fullName || '').toLowerCase().includes(searchText.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const handlePrint = (inv: any) => {
    setPrintInvoice(inv);
    setTimeout(() => {
      const printContent = document.getElementById('printable-admin-invoice-area');
      const WinPrint = window.open('', '', 'width=900,height=650');
      if (WinPrint && printContent) {
        WinPrint.document.write(`
          <html>
            <head>
              <title>Invoice ${inv.invoiceNumber}</title>
              <style>
                body { font-family: 'Inter', system-ui, sans-serif; padding: 40px; color: #1e293b; }
                .header { display: flex; justify-content: space-between; border-bottom: 2px solid #e2e8f0; padding-bottom: 20px; }
                .company-name { font-size: 28px; font-weight: 800; color: #6366f1; }
                .invoice-details { text-align: right; }
                .meta-section { display: flex; justify-content: space-between; margin-top: 30px; margin-bottom: 40px; }
                .bill-to { font-weight: 600; font-size: 16px; margin-bottom: 8px; }
                .table { width: 100%; border-collapse: collapse; margin-top: 20px; }
                .table th { background: #f8fafc; border-bottom: 2px solid #e2e8f0; padding: 12px; text-align: left; font-weight: 600; }
                .table td { border-bottom: 1px solid #e2e8f0; padding: 12px; }
                .total-box { display: flex; justify-content: flex-end; margin-top: 30px; font-size: 18px; font-weight: 700; }
                .footer { text-align: center; margin-top: 60px; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 20px; }
              </style>
            </head>
            <body>
              ${printContent.innerHTML}
              <script>
                window.onload = function() {
                  window.print();
                  window.close();
                }
              </script>
            </body>
          </html>
        `);
        WinPrint.document.close();
      }
    }, 200);
  };

  return (
    <div style={{ padding: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <Title level={2} style={{ margin: 0, fontWeight: 700, letterSpacing: '-0.02em' }}>
          💳 Financial Management Portal
        </Title>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => setCreateInvoiceOpen(true)}
          style={{ background: '#6366f1', border: 'none', height: 40, borderRadius: 10 }}
        >
          Create Client Invoice
        </Button>
      </div>
      <Paragraph style={{ color: darkMode ? '#94a3b8' : '#64748b', marginBottom: 24 }}>
        Admin billing terminal: Track payments, review bank proofs, and manage system-wide client invoices.
      </Paragraph>

      {/* Stats Section */}
      <Row gutter={[24, 24]} style={{ marginBottom: 32 }}>
        {[
          { label: 'Total Invoiced Amount', value: `$${stats.totalAmount.toFixed(2)}`, icon: <DollarCircleOutlined />, color: '#6366f1', bg: 'rgba(99, 102, 241, 0.1)' },
          { label: 'Paid / Confirmed Payments', value: `$${stats.paidAmount.toFixed(2)}`, icon: <CheckCircleOutlined />, color: '#10b981', bg: 'rgba(16, 185, 129, 0.1)' },
          { label: 'Unpaid / Pending Payments', value: `$${stats.pendingAmount.toFixed(2)}`, icon: <ExclamationCircleOutlined />, color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.1)' },
          { label: 'Overdue Payments', value: `$${stats.overdueAmount.toFixed(2)}`, icon: <ExclamationCircleOutlined />, color: '#ef4444', bg: 'rgba(239, 68, 68, 0.1)' }
        ].map(s => (
          <Col xs={24} sm={12} md={6} key={s.label}>
            <Card
              bordered={false}
              style={{
                ...glassCardStyle,
                background: darkMode ? 'rgba(30, 41, 59, 0.6)' : '#ffffff',
                padding: '8px 0'
              }}
            >
              <Space align="center" size={16}>
                <div style={{
                  width: 48,
                  height: 48,
                  borderRadius: 12,
                  background: s.bg,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 22,
                  color: s.color
                }}>
                  {s.icon}
                </div>
                <div>
                  <Text type="secondary" style={{ fontSize: 13, fontWeight: 500 }}>{s.label}</Text>
                  <div style={{ fontSize: 24, fontWeight: 800, color: darkMode ? '#f1f5f9' : '#0f172a', marginTop: 2 }}>{s.value}</div>
                </div>
              </Space>
            </Card>
          </Col>
        ))}
      </Row>

      {/* Main Filter & Table Card */}
      <Card style={glassCardStyle} bordered={false}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, gap: 16 }}>
          <Space size={12}>
            <span style={{ fontWeight: 600, color: darkMode ? '#cbd5e1' : '#475569' }}>Filter by Status:</span>
            {['ALL', 'PENDING', 'PAID', 'OVERDUE'].map(status => (
              <Button
                key={status}
                type={filterStatus === status ? 'primary' : 'default'}
                onClick={() => setFilterStatus(status)}
                style={{ borderRadius: 8 }}
              >
                {status}
              </Button>
            ))}
          </Space>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span style={{ fontWeight: 600, color: darkMode ? '#cbd5e1' : '#475569' }}><SearchOutlined /> Search:</span>
            <input
              placeholder="Invoice or client name..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              style={{
                padding: '6px 12px',
                borderRadius: 8,
                border: darkMode ? '1px solid rgba(255, 255, 255, 0.15)' : '1px solid #d9d9d9',
                background: darkMode ? '#1e293b' : '#fff',
                color: darkMode ? '#fff' : '#000',
                outline: 'none',
                width: 240
              }}
            />
          </div>
        </div>

        <Table
          loading={isLoading}
          dataSource={filteredInvoices}
          rowKey="id"
          pagination={{ pageSize: 8 }}
          columns={[
            {
              title: 'Invoice Number',
              dataIndex: 'invoiceNumber',
              key: 'invoiceNumber',
              render: (txt) => (
                <Space>
                  <FileTextOutlined style={{ color: '#6366f1' }} />
                  <Text style={{ fontWeight: 600, color: darkMode ? '#f1f5f9' : '#0f172a' }}>{txt}</Text>
                </Space>
              )
            },
            {
              title: 'Client Account',
              dataIndex: 'client',
              key: 'client',
              render: (c) => (
                <div>
                  <div style={{ fontWeight: 600 }}>{c?.fullName || 'Client'}</div>
                  <Text type="secondary" style={{ fontSize: 12 }}>{c?.email}</Text>
                </div>
              )
            },
            {
              title: 'Amount',
              dataIndex: 'amount',
              key: 'amount',
              render: (amt: number) => <span style={{ fontWeight: 700, color: '#6366f1' }}>${amt.toFixed(2)}</span>
            },
            {
              title: 'Status',
              dataIndex: 'status',
              key: 'status',
              render: (status: string) => (
                <Tag color={statusConfig[status]?.color || 'blue'} style={{ borderRadius: 6, padding: '2px 8px', fontWeight: 600 }}>
                  {statusConfig[status]?.label || status}
                </Tag>
              )
            },
            {
              title: 'Due Date',
              dataIndex: 'dueDate',
              key: 'dueDate',
              render: (date: string) => new Date(date).toLocaleDateString()
            },
            {
              title: 'Actions',
              key: 'actions',
              render: (_: any, rec: any) => (
                <Space>
                  <Button
                    icon={<EyeOutlined />}
                    type="text"
                    onClick={() => {
                      setSelectedInvoice(rec);
                      setDetailsVisible(true);
                    }}
                    style={{ color: '#3b82f6' }}
                  >
                    Details
                  </Button>
                  <Button
                    icon={<EditOutlined />}
                    type="text"
                    onClick={() => {
                      setSelectedInvoice(rec);
                      setStatusModalOpen(true);
                      statusForm.setFieldsValue({ status: rec.status });
                    }}
                    style={{ color: '#f59e0b' }}
                  >
                    Manage
                  </Button>
                  <Button
                    icon={<PrinterOutlined />}
                    type="text"
                    onClick={() => handlePrint(rec)}
                    style={{ color: '#6366f1' }}
                  >
                    Print
                  </Button>
                </Space>
              )
            }
          ]}
        />
      </Card>

      {/* View Details Drawer */}
      <Modal
        title="Invoice & Payment Operations"
        open={detailsVisible}
        onCancel={() => {
          setDetailsVisible(false);
          setSelectedInvoice(null);
        }}
        footer={null}
        destroyOnClose
      >
        {selectedInvoice && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <Title level={4} style={{ margin: 0 }}>Invoice {selectedInvoice.invoiceNumber}</Title>
              <Tag color={statusConfig[selectedInvoice.status]?.color}>
                {selectedInvoice.status}
              </Tag>
            </div>
            <Divider style={{ margin: '12px 0' }} />
            <Row gutter={[16, 16]}>
              <Col span={12}>
                <Text type="secondary">Client Full Name</Text>
                <div style={{ fontSize: 16, fontWeight: 700 }}>
                  {selectedInvoice.client?.fullName || 'Client'}
                </div>
                <Text type="secondary" style={{ fontSize: 12 }}>{selectedInvoice.client?.email}</Text>
              </Col>
              <Col span={12}>
                <Text type="secondary">Amount Due</Text>
                <div style={{ fontSize: 20, fontWeight: 800, color: '#6366f1' }}>
                  ${selectedInvoice.amount.toFixed(2)}
                </div>
              </Col>
              <Col span={12}>
                <Text type="secondary">Due Date</Text>
                <div style={{ fontSize: 14, fontWeight: 600 }}>
                  {new Date(selectedInvoice.dueDate).toLocaleDateString()}
                </div>
              </Col>
              <Col span={12}>
                <Text type="secondary">Generated At</Text>
                <div>{new Date(selectedInvoice.createdAt).toLocaleString()}</div>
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
                  { title: 'Paid', dataIndex: 'amount', render: (a) => <span style={{ fontWeight: 600 }}>${a.toFixed(2)}</span> },
                  { 
                    title: 'Proof Receipt', 
                    dataIndex: 'proofImage', 
                    render: (img) => img ? (
                      <a href={img} target="_blank" rel="noreferrer" style={{ color: '#6366f1', fontWeight: 600 }}>
                        View Receipt Image
                      </a>
                    ) : 'None' 
                  }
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
        destroyOnClose
      >
        <Form form={createForm} layout="vertical" onFinish={createInvoiceMutation.mutate}>
          <Form.Item name="clientId" label="Target Client Account" rules={[{ required: true, message: 'Please select a client account' }]}>
            <Select placeholder="Select Client Account">
              {clients.map((c: any) => (
                <Select.Option key={c.id} value={c.id}>
                  {c.fullName || 'Client'} ({c.email})
                </Select.Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item name="amount" label="Invoice Amount" rules={[{ required: true, message: 'Please enter total amount' }]}>
            <InputNumber style={{ width: '100%' }} min={0.01} precision={2} placeholder="e.g. 500.00" />
          </Form.Item>

          <Form.Item name="dueDate" label="Due Date" rules={[{ required: true, message: 'Please specify the payment due date' }]}>
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>

          <Space style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 24 }}>
            <Button onClick={() => setCreateInvoiceOpen(false)}>Cancel</Button>
            <Button type="primary" htmlType="submit" loading={createInvoiceMutation.isPending} style={{ background: '#6366f1', border: 'none' }}>
              Create & Generate Invoice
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
        destroyOnClose
      >
        {selectedInvoice && (
          <Form form={statusForm} layout="vertical" onFinish={updateStatusMutation.mutate}>
            <Paragraph>
              Manage billing state of invoice <Text strong>{selectedInvoice.invoiceNumber}</Text> billed to <Text strong>{selectedInvoice.client?.fullName || 'Client'}</Text>.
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
              <Button type="primary" htmlType="submit" loading={updateStatusMutation.isPending} style={{ background: '#6366f1', border: 'none' }}>
                Save Billing Status
              </Button>
            </Space>
          </Form>
        )}
      </Modal>

      {/* Hidden printable Area for Invoice PDF/Print */}
      {printInvoice && (
        <div id="printable-admin-invoice-area" style={{ display: 'none' }}>
          <div className="header">
            <div>
              <div className="company-name">SYNAPS TICKETING</div>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>Enterprise Infrastructure Solutions</div>
            </div>
            <div className="invoice-details">
              <div style={{ fontSize: 24, fontWeight: 700, color: '#1e293b' }}>INVOICE</div>
              <div style={{ fontSize: 14, fontWeight: 600, color: '#4f46e5', marginTop: 4 }}>{printInvoice.invoiceNumber}</div>
            </div>
          </div>

          <div className="meta-section">
            <div>
              <div className="bill-to">BILL TO:</div>
              <div><strong>{printInvoice.client?.fullName || 'Client Account'}</strong></div>
              <div>{printInvoice.client?.email || ''}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div><strong>Date Issued:</strong> {new Date(printInvoice.createdAt).toLocaleDateString()}</div>
              <div><strong>Due Date:</strong> {new Date(printInvoice.dueDate).toLocaleDateString()}</div>
              <div><strong>Status:</strong> {printInvoice.status}</div>
            </div>
          </div>

          <table className="table">
            <thead>
              <tr>
                <th>Service/Description</th>
                <th style={{ textAlign: 'right' }}>Tax Rate</th>
                <th style={{ textAlign: 'right' }}>Total Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Enterprise IT/OT Core Support SLA Services</td>
                <td style={{ textAlign: 'right' }}>0.0%</td>
                <td style={{ textAlign: 'right' }}><strong>${printInvoice.amount.toFixed(2)}</strong></td>
              </tr>
            </tbody>
          </table>

          <div className="total-box">
            Total Amount Due: ${printInvoice.amount.toFixed(2)}
          </div>

          <div className="footer">
            Thank you for your business! Please pay before the due date to avoid service interruptions.<br />
            For billing inquiries, reach out to billing@synaps-support.com.
          </div>
        </div>
      )}
    </div>
  );
}
