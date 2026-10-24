import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card, Table, Tag, Button, Modal, Form, Select, InputNumber, Upload,
  notification, Space, Row, Col, Typography, Badge, CardProps, Divider, UploadFile
} from 'antd';
import {
  CreditCardOutlined, UploadOutlined, FileTextOutlined,
  DollarCircleOutlined, CheckCircleOutlined, ExclamationCircleOutlined,
  PrinterOutlined, EyeOutlined, SearchOutlined
} from '@ant-design/icons';
import api from '../services/api';

const { Title, Text, Paragraph } = Typography;

interface ClientPaymentsProps {
  darkMode: boolean;
}

export default function ClientPayments({ darkMode }: ClientPaymentsProps) {
  const queryClient = useQueryClient();
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [searchText, setSearchText] = useState<string>('');
  
  const [payModalVisible, setPayModalVisible] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null);
  const [uploading, setUploading] = useState(false);
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [proofUrl, setProofUrl] = useState<string>('');
  
  const [detailsVisible, setDetailsVisible] = useState(false);
  const [printInvoice, setPrintInvoice] = useState<any>(null);
  const [form] = Form.useForm();

  // Fetch Invoices
  const { data: invoices = [], isLoading } = useQuery({
    queryKey: ['client-invoices'],
    queryFn: async () => (await api.get('/payments/invoices')).data,
    refetchInterval: 15000
  });

  // Fetch Stats
  const { data: stats = { totalAmount: 0, paidAmount: 0, pendingAmount: 0, overdueAmount: 0 } } = useQuery({
    queryKey: ['client-payment-stats'],
    queryFn: async () => (await api.get('/payments/stats')).data
  });

  // Submit Payment Proof Mutation
  const payMutation = useMutation({
    mutationFn: async (values: any) => {
      return api.post(`/payments/invoices/${selectedInvoice.id}/pay`, {
        amount: values.amount,
        method: values.method,
        proofImage: proofUrl
      });
    },
    onSuccess: () => {
      notification.success({ message: 'Success', description: 'Payment proof submitted successfully' });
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
    }
  });

  // Handle file upload custom request
  const handleUpload = async ({ file, onSuccess, onError }: any) => {
    setUploading(true);
    const formData = new FormData();
    formData.append('image', file);
    try {
      const res = await api.post('/upload-image', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setProofUrl(res.data.url);
      notification.success({ message: 'Success', description: 'Payment proof uploaded successfully!' });
      onSuccess(null, file);
    } catch (err: any) {
      notification.error({ message: 'Error', description: 'Failed to upload proof image' });
      onError(err);
    } finally {
      setUploading(false);
    }
  };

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
    const matchesSearch = inv.invoiceNumber.toLowerCase().includes(searchText.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const handlePrint = (inv: any) => {
    setPrintInvoice(inv);
    setTimeout(() => {
      const printContent = document.getElementById('printable-invoice-area');
      const WinPrint = window.open('', '', 'width=900,height=650');
      if (WinPrint && printContent) {
        WinPrint.document.write(`
          <html>
            <head>
              <title>Invoice ${inv.invoiceNumber}</title>
              <style>
                body { font-family: 'Inter', system-ui, sans-serif; padding: 40px; color: #1e293b; }
                .header { display: flex; justify-content: space-between; border-bottom: 2px solid #e2e8f0; padding-bottom: 20px; }
                .company-name { font-size: 28px; font-weight: 800; color: #4f46e5; }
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
    <div style={{ padding: '0 8px' }}>
      <Title level={2} style={{ marginBottom: 8, fontWeight: 700, letterSpacing: '-0.02em' }}>
        💰 Payments & Bills
      </Title>
      <Paragraph style={{ color: darkMode ? '#94a3b8' : '#64748b', marginBottom: 24 }}>
        Submit payment receipts and keep track of all your service invoices in real-time.
      </Paragraph>

      {/* Stats Section */}
      <Row gutter={[24, 24]} style={{ marginBottom: 32 }}>
        {[
          { label: 'Total Amount Due', value: `$${stats.totalAmount.toFixed(2)}`, icon: <DollarCircleOutlined />, color: '#6366f1', bg: 'rgba(99, 102, 241, 0.1)' },
          { label: 'Total Paid Amount', value: `$${stats.paidAmount.toFixed(2)}`, icon: <CheckCircleOutlined />, color: '#10b981', bg: 'rgba(16, 185, 129, 0.1)' },
          { label: 'Pending Payments', value: `$${stats.pendingAmount.toFixed(2)}`, icon: <ExclamationCircleOutlined />, color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.1)' },
          { label: 'Overdue Invoices', value: `$${stats.overdueAmount.toFixed(2)}`, icon: <ExclamationCircleOutlined />, color: '#ef4444', bg: 'rgba(239, 68, 68, 0.1)' }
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
              placeholder="e.g. INV-..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              style={{
                padding: '6px 12px',
                borderRadius: 8,
                border: darkMode ? '1px solid rgba(255, 255, 255, 0.15)' : '1px solid #d9d9d9',
                background: darkMode ? '#1e293b' : '#fff',
                color: darkMode ? '#fff' : '#000',
                outline: 'none'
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
              render: (txt, rec) => (
                <Space>
                  <FileTextOutlined style={{ color: '#6366f1' }} />
                  <Text style={{ fontWeight: 600, color: darkMode ? '#f1f5f9' : '#0f172a' }}>{txt}</Text>
                </Space>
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
                    icon={<PrinterOutlined />}
                    type="text"
                    onClick={() => handlePrint(rec)}
                    style={{ color: '#6366f1' }}
                  >
                    Print
                  </Button>
                  {rec.status !== 'PAID' && (
                    <Button
                      type="primary"
                      icon={<CreditCardOutlined />}
                      onClick={() => {
                        setSelectedInvoice(rec);
                        setPayModalVisible(true);
                        form.setFieldsValue({ amount: rec.amount });
                      }}
                      style={{ background: '#10b981', border: 'none', borderRadius: 8 }}
                    >
                      Pay Now
                    </Button>
                  )}
                </Space>
              )
            }
          ]}
        />
      </Card>

      {/* Invoice Details Drawer */}
      <Modal
        title="Invoice Details"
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
                <Text type="secondary">Amount Due</Text>
                <div style={{ fontSize: 20, fontWeight: 800, color: '#6366f1' }}>
                  ${selectedInvoice.amount.toFixed(2)}
                </div>
              </Col>
              <Col span={12}>
                <Text type="secondary">Due Date</Text>
                <div style={{ fontSize: 16, fontWeight: 600 }}>
                  {new Date(selectedInvoice.dueDate).toLocaleDateString()}
                </div>
              </Col>
              <Col span={12}>
                <Text type="secondary">Created On</Text>
                <div>{new Date(selectedInvoice.createdAt).toLocaleDateString()}</div>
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
                  { title: 'Paid', dataIndex: 'amount', render: (a) => <span style={{ fontWeight: 600 }}>${a.toFixed(2)}</span> },
                  { 
                    title: 'Proof', 
                    dataIndex: 'proofImage', 
                    render: (img) => img ? (
                      <a href={img} target="_blank" rel="noreferrer" style={{ color: '#6366f1', fontWeight: 600 }}>
                        View Receipt
                      </a>
                    ) : 'None' 
                  }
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
        destroyOnClose
      >
        {selectedInvoice && (
          <Form form={form} layout="vertical" onFinish={payMutation.mutate}>
            <Paragraph>
              You are paying invoice <Text strong>{selectedInvoice.invoiceNumber}</Text> with total due amount <Text strong style={{ color: '#6366f1' }}>${selectedInvoice.amount.toFixed(2)}</Text>.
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
                <div style={{ marginTop: 8 }}>
                  <Badge status="success" text="Receipt image verified & saved successfully!" />
                </div>
              )}
            </Form.Item>

            <Space style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 24 }}>
              <Button onClick={() => setPayModalVisible(false)}>Cancel</Button>
              <Button type="primary" htmlType="submit" loading={payMutation.isPending} style={{ background: '#10b981', border: 'none' }}>
                Confirm Payment Receipt
              </Button>
            </Space>
          </Form>
        )}
      </Modal>

      {/* Hidden printable Area for Invoice PDF/Print */}
      {printInvoice && (
        <div id="printable-invoice-area" style={{ display: 'none' }}>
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
              <div><strong>Date Issued:</strong> ${new Date(printInvoice.createdAt).toLocaleDateString()}</div>
              <div><strong>Due Date:</strong> ${new Date(printInvoice.dueDate).toLocaleDateString()}</div>
              <div><strong>Status:</strong> ${printInvoice.status}</div>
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
                <td style={{ textAlign: 'right' }}><strong>$${printInvoice.amount.toFixed(2)}</strong></td>
              </tr>
            </tbody>
          </table>

          <div className="total-box">
            Total Amount Due: $${printInvoice.amount.toFixed(2)}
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
