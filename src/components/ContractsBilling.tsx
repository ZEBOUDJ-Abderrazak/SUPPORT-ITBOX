import { useState } from 'react';
import {
  Table, Card, Button, Tag, Space, Modal, Form, Input, Select, Progress,
  Typography, Row, Col, Statistic, notification, Divider
} from 'antd';
import {
  FileProtectOutlined, PlusOutlined, DollarOutlined, ClockCircleOutlined,
  CheckCircleOutlined, AlertOutlined, SafetyCertificateOutlined
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { ServiceContract, CustomerOrganization } from '../types';

const { Title, Text, Paragraph } = Typography;

interface ContractsProps {
  darkMode?: boolean;
}

export default function ContractsBilling({ darkMode }: ContractsProps) {
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [form] = Form.useForm();
  const queryClient = useQueryClient();

  const { data: contracts = [], isLoading } = useQuery<ServiceContract[]>({
    queryKey: ['contracts'],
    queryFn: async () => (await api.get('/contracts')).data,
  });

  const { data: organizations = [] } = useQuery<CustomerOrganization[]>({
    queryKey: ['customers'],
    queryFn: async () => (await api.get('/customers')).data,
  });

  const createMutation = useMutation({
    mutationFn: (values: any) => api.post('/contracts', values),
    onSuccess: () => {
      notification.success({ message: 'Success', description: 'Service contract registered successfully!' });
      setCreateModalOpen(false);
      form.resetFields();
      queryClient.invalidateQueries({ queryKey: ['contracts'] });
    },
  });

  const columns = [
    {
      title: 'Contract # & Plan',
      key: 'plan',
      render: (_: any, record: ServiceContract) => (
        <div>
          <span style={{ fontWeight: 700, fontFamily: 'monospace', color: '#2563eb' }}>
            {record.contractNumber}
          </span>
          <div style={{ fontWeight: 600, fontSize: 14, color: darkMode ? '#f8fafc' : '#0f172a', marginTop: 2 }}>
            {record.planName}
          </div>
          <div style={{ fontSize: 12, color: '#64748b' }}>
            Client: <strong>{record.organizationName}</strong>
          </div>
        </div>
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
          STANDARD: 'default',
        };
        return <Tag color={colors[tier] || 'blue'} style={{ fontWeight: 700 }}>{tier}</Tag>;
      },
    },
    {
      title: 'Monthly Hours Utilization',
      key: 'hours',
      render: (_: any, record: ServiceContract) => {
        const percent = Math.min(100, Math.round((record.usedHoursThisMonth / record.monthlyHours) * 100));
        return (
          <div style={{ width: 180 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
              <span>{record.usedHoursThisMonth}h used</span>
              <span>{record.monthlyHours}h total</span>
            </div>
            <Progress
              percent={percent}
              size="small"
              strokeColor={percent > 90 ? '#ef4444' : percent > 70 ? '#f59e0b' : '#10b981'}
            />
          </div>
        );
      },
    },
    {
      title: 'Monthly Recurring Fee',
      key: 'fee',
      render: (_: any, record: ServiceContract) => (
        <span style={{ fontWeight: 700, fontSize: 14, color: '#10b981' }}>
          {record.monthlyFee.toLocaleString()} {record.currency || 'DZD'}
        </span>
      ),
    },
    {
      title: 'Renewal Date',
      dataIndex: 'renewalDate',
      key: 'renewalDate',
      render: (d: string) => (
        <span style={{ fontSize: 12, color: '#64748b' }}>
          {d}
        </span>
      ),
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      render: (st: string) => (
        <Tag color={st === 'ACTIVE' ? 'success' : st === 'RENEWAL_DUE' ? 'warning' : 'error'}>
          {st === 'RENEWAL_DUE' ? 'Renewal Due' : st}
        </Tag>
      ),
    },
  ];

  const currencies = Array.from(new Set(contracts.map(c => c.currency || 'DZD')));
  const mrrDisplay =
    contracts.length === 0
      ? '0 DZD'
      : currencies.length === 1
      ? `${contracts.reduce((sum, c) => sum + (c.monthlyFee || 0), 0).toLocaleString()} ${currencies[0]}`
      : currencies
          .map(cur => `${contracts.filter(c => (c.currency || 'DZD') === cur).reduce((s, c) => s + (c.monthlyFee || 0), 0).toLocaleString()} ${cur}`)
          .join(' + ');

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <Title level={4} style={{ margin: 0, color: darkMode ? '#f8fafc' : '#0f172a' }}>
            <FileProtectOutlined style={{ marginRight: 8, color: '#2563eb' }} />
            Service Level Contracts & Support Plans
          </Title>
          <Text type="secondary" style={{ fontSize: 13 }}>
            Manage recurring maintenance agreements, monthly support hours quotas, and SLA guarantees.
          </Text>
        </div>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => setCreateModalOpen(true)}
          style={{ background: '#2563eb', borderColor: '#2563eb', borderRadius: 8 }}
        >
          New Service Contract
        </Button>
      </div>

      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 12, background: darkMode ? '#1e293b' : '#fff', border: '1px solid #e2e8f0' }}>
            <Statistic title="Active Contracts" value={contracts.length} prefix={<FileProtectOutlined />} valueStyle={{ color: '#2563eb', fontVariantNumeric: 'tabular-nums' }} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 12, background: darkMode ? '#1e293b' : '#fff', border: '1px solid #e2e8f0' }}>
            <Statistic title="Monthly Revenue (MRR)" value={mrrDisplay} valueStyle={{ color: '#059669', fontSize: 18, fontVariantNumeric: 'tabular-nums' }} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 12, background: darkMode ? '#1e293b' : '#fff', border: '1px solid #e2e8f0' }}>
            <Statistic title="Total Allocated Hours" value={contracts.reduce((sum, c) => sum + (c.monthlyHours || 0), 0)} suffix="hrs" valueStyle={{ color: '#7c3aed', fontVariantNumeric: 'tabular-nums' }} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 12, background: darkMode ? '#1e293b' : '#fff', border: '1px solid #e2e8f0' }}>
            <Statistic title="Hours Consumed" value={contracts.reduce((sum, c) => sum + (c.usedHoursThisMonth || 0), 0)} suffix="hrs" valueStyle={{ color: '#d97706', fontVariantNumeric: 'tabular-nums' }} />
          </Card>
        </Col>
      </Row>

      <Table
        dataSource={Array.isArray(contracts) ? contracts : []}
        columns={columns}
        rowKey="id"
        loading={isLoading}
        pagination={{ pageSize: 8 }}
        style={{ borderRadius: 12, overflow: 'hidden' }}
      />

      {/* Create Contract Modal */}
      <Modal
        title={<div style={{ fontWeight: 700, fontSize: 18 }}>Register New Service Agreement</div>}
        open={createModalOpen}
        onCancel={() => setCreateModalOpen(false)}
        footer={null}
        width={640}
      >
        <Form form={form} layout="vertical" onFinish={createMutation.mutate} style={{ marginTop: 12 }}>
          <Form.Item name="organizationId" label="Customer Organization" rules={[{ required: true }]}>
            <Select placeholder="Select customer">
              {organizations.map(o => (
                <Select.Option key={o.id} value={o.id}>{o.name}</Select.Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item name="planName" label="Plan / Agreement Title" initialValue="Enterprise Managed IT & OT Infrastructure" rules={[{ required: true }]}>
            <Input placeholder="e.g. 24/7 Redundant IT Infrastructure SLA" />
          </Form.Item>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="slaTier" label="SLA Support Tier" initialValue="GOLD">
                <Select>
                  <Select.Option value="PLATINUM">Platinum (15-min to 1-hr response)</Select.Option>
                  <Select.Option value="GOLD">Gold (4-hr business response)</Select.Option>
                  <Select.Option value="SILVER">Silver (8-hr response)</Select.Option>
                  <Select.Option value="STANDARD">Standard (Next Business Day)</Select.Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="monthlyHours" label="Included Support Hours / Month" initialValue={30} rules={[{ required: true }]}>
                <Input type="number" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={14}>
              <Form.Item name="monthlyFee" label="Monthly Fee Amount" initialValue={150000} rules={[{ required: true }]}>
                <Input type="number" step="1000" />
              </Form.Item>
            </Col>
            <Col span={10}>
              <Form.Item name="currency" label="Currency" initialValue="DZD">
                <Select>
                  <Select.Option value="DZD">DZD (Algerian Dinar)</Select.Option>
                  <Select.Option value="EUR">EUR (Euro)</Select.Option>
                  <Select.Option value="USD">USD (Dollar)</Select.Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="startDate" label="Contract Start Date" initialValue={new Date().toISOString().slice(0, 10)}>
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="renewalDate" label="Contract Renewal Date" initialValue={new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10)}>
                <Input type="date" />
              </Form.Item>
            </Col>
          </Row>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <Button onClick={() => setCreateModalOpen(false)}>Cancel</Button>
            <Button type="primary" htmlType="submit" loading={createMutation.isPending} style={{ background: '#2563eb', borderColor: '#2563eb' }}>
              Create Contract
            </Button>
          </div>
        </Form>
      </Modal>
    </div>
  );
}
