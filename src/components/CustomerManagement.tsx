import { useState } from 'react';
import {
  Table, Card, Button, Tag, Space, Modal, Form, Input, Select, Drawer,
  Typography, Row, Col, Statistic, Tooltip, notification, Popconfirm
} from 'antd';
import {
  PlusOutlined, BankOutlined, PhoneOutlined, MailOutlined,
  EnvironmentOutlined, SearchOutlined, CheckCircleOutlined,
  ThunderboltOutlined, ExportOutlined, MessageOutlined
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { CustomerOrganization } from '../types';
import { AssignedAgentsTab } from './AssignedAgentsTab';

const { Title, Text, Paragraph } = Typography;

interface CustomerManagementProps {
  darkMode?: boolean;
}

export default function CustomerManagement({ darkMode }: CustomerManagementProps) {
  const [search, setSearch] = useState('');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [selectedOrg, setSelectedOrg] = useState<CustomerOrganization | null>(null);
  const [form] = Form.useForm();
  const queryClient = useQueryClient();

  const { data: organizations = [], isLoading } = useQuery<CustomerOrganization[]>({
    queryKey: ['customers'],
    queryFn: async () => {
      try {
        const res = await api.get('/customers');
        return Array.isArray(res.data) ? res.data : [];
      } catch (err) {
        return [];
      }
    },
  });

  const createMutation = useMutation({
    mutationFn: (values: any) => api.post('/customers', values),
    onSuccess: () => {
      notification.success({ message: 'Success', description: 'Customer organization added successfully' });
      setCreateModalOpen(false);
      form.resetFields();
      queryClient.invalidateQueries({ queryKey: ['customers'] });
    },
    onError: (err: any) => {
      notification.error({ message: 'Error', description: err.response?.data?.error || 'Failed to create organization' });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/customers/${id}`),
    onSuccess: () => {
      notification.success({ message: 'Success', description: 'Organization deleted' });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      setSelectedOrg(null);
    }
  });

  const filteredOrgs = organizations.filter(o => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      o.name.toLowerCase().includes(q) ||
      o.customerRef.toLowerCase().includes(q) ||
      o.industry.toLowerCase().includes(q) ||
      o.primaryContact.toLowerCase().includes(q) ||
      o.city.toLowerCase().includes(q)
    );
  });

  const columns = [
    {
      title: 'Organization',
      key: 'name',
      render: (_: any, record: CustomerOrganization) => (
        <div>
          <div style={{ fontWeight: 700, fontSize: 14, color: darkMode ? '#f8fafc' : '#0f172a' }}>
            {record.name}
          </div>
          <span style={{ fontSize: 11, fontFamily: 'monospace', color: '#2563eb', background: darkMode ? 'rgba(37,99,235,0.2)' : '#eff6ff', padding: '1px 6px', borderRadius: 4 }}>
            {record.customerRef}
          </span>
          <span style={{ fontSize: 12, color: '#64748b', marginLeft: 8 }}>{record.industry}</span>
        </div>
      ),
    },
    {
      title: 'Location',
      key: 'location',
      render: (_: any, record: CustomerOrganization) => (
        <span style={{ fontSize: 13, color: darkMode ? '#94a3b8' : '#475569' }}>
          <EnvironmentOutlined style={{ marginRight: 4, color: '#2563eb' }} />
          {record.city}, {record.country}
        </span>
      ),
    },
    {
      title: 'Primary Contact',
      key: 'primaryContact',
      render: (_: any, record: CustomerOrganization) => (
        <div>
          <div style={{ fontWeight: 600, fontSize: 13 }}>{record.primaryContact}</div>
          <div style={{ fontSize: 12, color: '#64748b' }}>
            <MailOutlined style={{ marginRight: 4 }} />
            {record.email}
          </div>
        </div>
      ),
    },
    {
      title: 'Direct Telephony / WhatsApp',
      key: 'communication',
      render: (_: any, record: CustomerOrganization) => (
        <Space size="small">
          <Tooltip title={`Click to Call ${record.phone}`}>
            <a
              href={`tel:${record.phone.replace(/\s+/g, '')}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '4px 8px',
                borderRadius: 6,
                background: darkMode ? '#1e293b' : '#eff6ff',
                color: '#2563eb',
                fontSize: 12,
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              <PhoneOutlined /> Call
            </a>
          </Tooltip>
          {record.whatsapp && (
            <Tooltip title={`Open WhatsApp chat with ${record.whatsapp}`}>
              <a
                href={`https://wa.me/${record.whatsapp.replace(/[^0-9]/g, '')}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '4px 8px',
                  borderRadius: 6,
                  background: darkMode ? '#064e3b' : '#ecfdf5',
                  color: '#10b981',
                  fontSize: 12,
                  fontWeight: 600,
                  textDecoration: 'none',
                }}
              >
                <MessageOutlined /> WhatsApp
              </a>
            </Tooltip>
          )}
        </Space>
      ),
    },
    {
      title: 'SLA Tier',
      dataIndex: 'slaTier',
      key: 'slaTier',
      render: (tier: string) => {
        const colors: Record<string, string> = {
          PLATINUM: 'purple',
          GOLD: 'gold',
          SILVER: 'blue',
          STANDARD: 'default'
        };
        return <Tag color={colors[tier] || 'blue'} style={{ fontWeight: 600 }}>{tier}</Tag>;
      }
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      render: (st: string) => (
        <Tag color={st === 'ACTIVE' ? 'success' : st === 'TRIAL' ? 'processing' : 'error'}>
          {st}
        </Tag>
      )
    },
    {
      title: 'Action',
      key: 'action',
      render: (_: any, record: CustomerOrganization) => (
        <Button size="small" type="link" onClick={() => setSelectedOrg(record)}>
          View Details
        </Button>
      )
    }
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <Title level={4} style={{ margin: 0, color: darkMode ? '#f8fafc' : '#0f172a' }}>
            <BankOutlined style={{ marginRight: 8, color: '#2563eb' }} />
            Customer Organizations & Client CRM
          </Title>
          <Text type="secondary" style={{ fontSize: 13 }}>
            Manage client enterprises, primary technical liaisons, service level agreements, and telephony links.
          </Text>
        </div>
        <Space>
          <Input
            prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
            placeholder="Search company, contact, city..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ width: 280, borderRadius: 8 }}
            allowClear
          />
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setCreateModalOpen(true)}
            style={{ background: '#2563eb', borderColor: '#2563eb', borderRadius: 8 }}
          >
            Add Organization
          </Button>
        </Space>
      </div>

      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 12, background: darkMode ? '#1e293b' : '#fff' }}>
            <Statistic title="Total Organizations" value={organizations.length} prefix={<BankOutlined />} valueStyle={{ color: '#2563eb' }} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 12, background: darkMode ? '#1e293b' : '#fff' }}>
            <Statistic title="Active Contracts" value={organizations.filter(o => o.status === 'ACTIVE').length} prefix={<CheckCircleOutlined />} valueStyle={{ color: '#10b981' }} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 12, background: darkMode ? '#1e293b' : '#fff' }}>
            <Statistic title="Platinum SLA" value={organizations.filter(o => o.slaTier === 'PLATINUM').length} prefix={<ThunderboltOutlined />} valueStyle={{ color: '#8b5cf6' }} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 12, background: darkMode ? '#1e293b' : '#fff' }}>
            <Statistic title="Standard / Gold" value={organizations.filter(o => ['GOLD', 'STANDARD'].includes(o.slaTier)).length} valueStyle={{ color: '#f59e0b' }} />
          </Card>
        </Col>
      </Row>

      <Table
        dataSource={Array.isArray(filteredOrgs) ? filteredOrgs : []}
        columns={columns}
        rowKey="id"
        loading={isLoading}
        pagination={{ pageSize: 8 }}
        style={{ borderRadius: 12, overflow: 'hidden' }}
      />

      {/* Create Modal */}
      <Modal
        title={<div style={{ fontWeight: 700, fontSize: 18 }}>Register New Customer Organization</div>}
        open={createModalOpen}
        onCancel={() => setCreateModalOpen(false)}
        footer={null}
        width={680}
      >
        <Form form={form} layout="vertical" onFinish={createMutation.mutate} style={{ marginTop: 12 }}>
          <Row gutter={16}>
            <Col span={14}>
              <Form.Item name="name" label="Company Name" rules={[{ required: true, message: 'Company name is required' }]}>
                <Input placeholder="e.g. SARL Atlas Logistics" />
              </Form.Item>
            </Col>
            <Col span={10}>
              <Form.Item name="industry" label="Industry Sector" initialValue="Technology & Services">
                <Select>
                  <Select.Option value="Technology & Services">Technology & Services</Select.Option>
                  <Select.Option value="Healthcare & Medical Devices">Healthcare & Medical Devices</Select.Option>
                  <Select.Option value="Financial Services & Fintech">Financial Services & Fintech</Select.Option>
                  <Select.Option value="Logistics & Supply Chain">Logistics & Supply Chain</Select.Option>
                  <Select.Option value="Industrial Manufacturing">Industrial Manufacturing</Select.Option>
                  <Select.Option value="Education & Public Sector">Education & Public Sector</Select.Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="primaryContact" label="Primary Contact Person" rules={[{ required: true }]}>
                <Input placeholder="e.g. Karim Bouzid" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="email" label="Contact Email" rules={[{ required: true, type: 'email' }]}>
                <Input placeholder="contact@company.dz" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="phone" label="Direct Phone (with Country Code)" rules={[{ required: true }]}>
                <Input placeholder="+213 23 85 41 20" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="whatsapp" label="WhatsApp Number (Optional)">
                <Input placeholder="+213 550 12 34 56" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={14}>
              <Form.Item name="address" label="Site Address">
                <Input placeholder="Zone Industrielle Oued Smar, Lot 14" />
              </Form.Item>
            </Col>
            <Col span={5}>
              <Form.Item name="city" label="City" initialValue="Algiers">
                <Input placeholder="Algiers" />
              </Form.Item>
            </Col>
            <Col span={5}>
              <Form.Item name="country" label="Country" initialValue="Algeria">
                <Input placeholder="Algeria" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="slaTier" label="SLA Support Tier" initialValue="GOLD">
                <Select>
                  <Select.Option value="PLATINUM">Platinum (1-Hour Response, 24/7)</Select.Option>
                  <Select.Option value="GOLD">Gold (4-Hour Response, Business Hours)</Select.Option>
                  <Select.Option value="SILVER">Silver (8-Hour Response)</Select.Option>
                  <Select.Option value="STANDARD">Standard (Next Business Day)</Select.Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="billingCurrency" label="Billing Currency" initialValue="DZD">
                <Select>
                  <Select.Option value="DZD">DZD (Algerian Dinar)</Select.Option>
                  <Select.Option value="EUR">EUR (Euro)</Select.Option>
                  <Select.Option value="USD">USD (US Dollar)</Select.Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="notes" label="Technical & Account Notes">
            <Input.TextArea placeholder="Special infrastructure requirements, network credentials, key stakeholders..." rows={3} />
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <Button onClick={() => setCreateModalOpen(false)}>Cancel</Button>
            <Button type="primary" htmlType="submit" loading={createMutation.isPending} style={{ background: '#2563eb' }}>
              Save Organization
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Organization Details Drawer */}
      <Drawer
        open={!!selectedOrg}
        onClose={() => setSelectedOrg(null)}
        width={560}
        title={
          <div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{selectedOrg?.name}</div>
            <div style={{ fontSize: 12, color: '#2563eb', fontFamily: 'monospace' }}>{selectedOrg?.customerRef}</div>
          </div>
        }
      >
        {selectedOrg && (
          <div>
            <Card size="small" style={{ marginBottom: 16, borderRadius: 10, background: darkMode ? '#1e293b' : '#f8fafc' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: 12, color: '#64748b' }}>SLA TIER</div>
                  <Tag color="purple" style={{ fontWeight: 700, fontSize: 14 }}>{selectedOrg.slaTier}</Tag>
                </div>
                <div>
                  <div style={{ fontSize: 12, color: '#64748b' }}>BILLING CURRENCY</div>
                  <Tag color="blue" style={{ fontWeight: 700 }}>{selectedOrg.billingCurrency}</Tag>
                </div>
                <div>
                  <div style={{ fontSize: 12, color: '#64748b' }}>STATUS</div>
                  <Tag color="green">{selectedOrg.status}</Tag>
                </div>
              </div>
            </Card>

            <Title level={5}>Contact Information</Title>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
              <div><strong>Primary Contact:</strong> {selectedOrg.primaryContact}</div>
              <div><strong>Email:</strong> <a href={`mailto:${selectedOrg.email}`}>{selectedOrg.email}</a></div>
              <div>
                <strong>Phone:</strong>{' '}
                <a href={`tel:${selectedOrg.phone.replace(/\s+/g, '')}`} style={{ color: '#2563eb', fontWeight: 600 }}>
                  <PhoneOutlined /> {selectedOrg.phone} (Click-to-Call)
                </a>
              </div>
              {selectedOrg.whatsapp && (
                <div>
                  <strong>WhatsApp:</strong>{' '}
                  <a href={`https://wa.me/${selectedOrg.whatsapp.replace(/[^0-9]/g, '')}`} target="_blank" rel="noopener noreferrer" style={{ color: '#10b981', fontWeight: 600 }}>
                    <MessageOutlined /> {selectedOrg.whatsapp}
                  </a>
                </div>
              )}
              <div><strong>Address:</strong> {selectedOrg.address}, {selectedOrg.city}, {selectedOrg.country}</div>
            </div>

            <Title level={5}>Account Notes</Title>
            <Paragraph style={{ background: darkMode ? '#1e293b' : '#f1f5f9', padding: 12, borderRadius: 8, fontSize: 13 }}>
              {selectedOrg.notes || 'No account notes specified.'}
            </Paragraph>

            <div style={{ marginTop: 24, paddingTop: 16, borderTop: darkMode ? '1px solid #334155' : '1px solid #e2e8f0' }}>
              <AssignedAgentsTab organizationId={selectedOrg.id} organizationName={selectedOrg.name} />
            </div>

            <div style={{ marginTop: 32, display: 'flex', justifyContent: 'flex-end' }}>
              <Popconfirm
                title="Delete this organization?"
                description="This will permanently delete the organization profile."
                onConfirm={() => deleteMutation.mutate(selectedOrg.id)}
                okText="Yes, Delete"
                okType="danger"
              >
                <Button danger>Delete Organization</Button>
              </Popconfirm>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
