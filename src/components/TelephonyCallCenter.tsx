import { useState } from 'react';
import {
  Table, Card, Button, Tag, Space, Modal, Form, Input, Select,
  Typography, Row, Col, Statistic, Tooltip, notification
} from 'antd';
import {
  PhoneOutlined, PlusOutlined, ClockCircleOutlined, CheckCircleOutlined,
  CalendarOutlined, SearchOutlined, AlertOutlined, UserOutlined,
  ArrowUpOutlined, ArrowDownOutlined
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { CallRecord, CustomerOrganization } from '../types';

const { Title, Text, Paragraph } = Typography;

interface TelephonyProps {
  darkMode?: boolean;
}

export default function TelephonyCallCenter({ darkMode }: TelephonyProps) {
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [form] = Form.useForm();
  const queryClient = useQueryClient();

  const { data: calls = [], isLoading } = useQuery<CallRecord[]>({
    queryKey: ['calls'],
    queryFn: async () => (await api.get('/calls')).data,
  });

  const { data: organizations = [] } = useQuery<CustomerOrganization[]>({
    queryKey: ['customers'],
    queryFn: async () => (await api.get('/customers')).data,
  });

  const logCallMutation = useMutation({
    mutationFn: (values: any) => api.post('/calls', values),
    onSuccess: () => {
      notification.success({ message: 'Success', description: 'Call interaction logged successfully!' });
      setLogModalOpen(false);
      form.resetFields();
      queryClient.invalidateQueries({ queryKey: ['calls'] });
    },
  });

  const filteredCalls = calls.filter(c => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      c.contactName.toLowerCase().includes(q) ||
      c.phoneNumber.includes(q) ||
      (c.organizationName && c.organizationName.toLowerCase().includes(q)) ||
      (c.notes && c.notes.toLowerCase().includes(q))
    );
  });

  const columns = [
    {
      title: 'Type & Contact',
      key: 'contact',
      render: (_: any, record: CallRecord) => (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Tag color={record.direction === 'INBOUND' ? 'green' : 'blue'}>
              {record.direction === 'INBOUND' ? <ArrowDownOutlined /> : <ArrowUpOutlined />} {record.direction}
            </Tag>
            <span style={{ fontWeight: 700, fontSize: 14 }}>{record.contactName}</span>
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
            {record.organizationName || 'Customer Client'}
          </div>
        </div>
      ),
    },
    {
      title: 'Phone Number & Click-to-Call',
      key: 'phone',
      render: (_: any, record: CallRecord) => (
        <Space size="middle">
          <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>{record.phoneNumber}</span>
          <Tooltip title={`Initiate Call via device (${record.phoneNumber})`}>
            <a
              href={`tel:${record.phoneNumber.replace(/\s+/g, '')}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '4px 10px',
                borderRadius: 6,
                background: '#eff6ff',
                color: '#2563eb',
                fontSize: 12,
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              <PhoneOutlined /> Click-to-Call
            </a>
          </Tooltip>
        </Space>
      ),
    },
    {
      title: 'Duration',
      dataIndex: 'durationSeconds',
      key: 'duration',
      render: (sec: number) => {
        const mins = Math.floor(sec / 60);
        const remSecs = sec % 60;
        return (
          <span style={{ fontSize: 13, color: '#475569' }}>
            <ClockCircleOutlined style={{ marginRight: 4 }} />
            {mins}m {remSecs}s
          </span>
        );
      },
    },
    {
      title: 'Outcome',
      dataIndex: 'outcome',
      key: 'outcome',
      render: (out: string) => {
        const colors: Record<string, string> = {
          RESOLVED: 'success',
          FOLLOW_UP_REQUIRED: 'warning',
          ESCALATED: 'error',
          NO_ANSWER: 'default',
          VOICEMAIL: 'purple',
        };
        return <Tag color={colors[out] || 'default'}>{out.replace(/_/g, ' ')}</Tag>;
      },
    },
    {
      title: 'Handled By',
      dataIndex: 'agentName',
      key: 'agentName',
      render: (ag: string) => (
        <span style={{ fontSize: 12, color: '#64748b' }}>
          <UserOutlined style={{ marginRight: 4 }} />
          {ag}
        </span>
      ),
    },
    {
      title: 'Date & Time',
      dataIndex: 'callDate',
      key: 'callDate',
      render: (d: string) => (
        <span style={{ fontSize: 12, color: '#64748b' }}>
          {new Date(d).toLocaleString()}
        </span>
      ),
    },
    {
      title: 'Notes & Follow-up',
      key: 'notes',
      render: (_: any, record: CallRecord) => (
        <div style={{ maxWidth: 280 }}>
          <Text ellipsis={{ tooltip: record.notes }} style={{ fontSize: 12 }}>
            {record.notes}
          </Text>
          {record.followUpDate && (
            <div style={{ fontSize: 11, color: '#f59e0b', marginTop: 2 }}>
              <CalendarOutlined style={{ marginRight: 4 }} />
              Follow up: {record.followUpDate}
            </div>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <Title level={4} style={{ margin: 0, color: darkMode ? '#f8fafc' : '#0f172a' }}>
            <PhoneOutlined style={{ marginRight: 8, color: '#2563eb' }} />
            Telephony & Click-to-Call Call Center
          </Title>
          <Text type="secondary" style={{ fontSize: 13 }}>
            Track inbound customer hotlines, dial customer contacts directly via supported VoIP/Tel protocols, and log call outcomes.
          </Text>
        </div>
        <Space>
          <Input
            prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
            placeholder="Search contact, number, notes..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ width: 280, borderRadius: 8 }}
            allowClear
          />
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setLogModalOpen(true)}
            style={{ background: '#2563eb', borderColor: '#2563eb', borderRadius: 8 }}
          >
            Log Call Record
          </Button>
        </Space>
      </div>

      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 12, background: darkMode ? '#1e293b' : '#fff' }}>
            <Statistic title="Total Calls Logged" value={calls.length} prefix={<PhoneOutlined />} valueStyle={{ color: '#2563eb' }} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 12, background: darkMode ? '#1e293b' : '#fff' }}>
            <Statistic title="Resolved Immediately" value={calls.filter(c => c.outcome === 'RESOLVED').length} prefix={<CheckCircleOutlined />} valueStyle={{ color: '#16a34a' }} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 12, background: darkMode ? '#1e293b' : '#fff' }}>
            <Statistic title="Pending Follow-ups" value={calls.filter(c => c.outcome === 'FOLLOW_UP_REQUIRED').length} prefix={<AlertOutlined />} valueStyle={{ color: '#d97706' }} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 12, background: darkMode ? '#1e293b' : '#fff' }}>
            <Statistic
              title="Avg Duration"
              value={(() => {
                if (calls.length === 0) return '0m 0s';
                const avgSec = Math.round(calls.reduce((sum, c) => sum + (Number(c.durationSeconds) || 0), 0) / calls.length);
                return `${Math.floor(avgSec / 60)}m ${avgSec % 60}s`;
              })()}
              prefix={<ClockCircleOutlined />}
              valueStyle={{ color: '#2563eb' }}
            />
          </Card>
        </Col>
      </Row>

      <Table
        dataSource={Array.isArray(filteredCalls) ? filteredCalls : []}
        columns={columns}
        rowKey="id"
        loading={isLoading}
        pagination={{ pageSize: 8 }}
        style={{ borderRadius: 12, overflow: 'hidden' }}
      />

      {/* Log Call Modal */}
      <Modal
        title={<div style={{ fontWeight: 700, fontSize: 18 }}>Log Phone Call Interaction</div>}
        open={logModalOpen}
        onCancel={() => setLogModalOpen(false)}
        footer={null}
        width={620}
      >
        <Form form={form} layout="vertical" onFinish={logCallMutation.mutate} style={{ marginTop: 12 }}>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="direction" label="Call Direction" initialValue="OUTBOUND">
                <Select>
                  <Select.Option value="OUTBOUND">Outbound (We Called Client)</Select.Option>
                  <Select.Option value="INBOUND">Inbound (Client Called Support)</Select.Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="outcome" label="Call Outcome" initialValue="RESOLVED">
                <Select>
                  <Select.Option value="RESOLVED">Resolved on Call</Select.Option>
                  <Select.Option value="FOLLOW_UP_REQUIRED">Follow-up Required</Select.Option>
                  <Select.Option value="ESCALATED">Escalated to Field Tech / Manager</Select.Option>
                  <Select.Option value="NO_ANSWER">No Answer / Busy</Select.Option>
                  <Select.Option value="VOICEMAIL">Voicemail Left</Select.Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="contactName" label="Contact Person Name" rules={[{ required: true }]}>
                <Input placeholder="e.g. Karim Bouzid" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="phoneNumber" label="Phone Number" rules={[{ required: true }]}>
                <Input placeholder="+213 550 12 34 56" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={14}>
              <Form.Item name="organizationId" label="Related Organization (Optional)">
                <Select placeholder="Link to company">
                  {organizations.map(o => (
                    <Select.Option key={o.id} value={o.id}>{o.name}</Select.Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={10}>
              <Form.Item name="durationSeconds" label="Call Duration (Seconds)" initialValue={180}>
                <Input type="number" step="30" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="notes" label="Call Summary & Discussion Notes" rules={[{ required: true }]}>
            <Input.TextArea placeholder="Key points discussed, technical problems addressed, customer sentiment..." rows={3} />
          </Form.Item>

          <Form.Item name="followUpDate" label="Follow-up Reminder Date (If required)">
            <Input type="date" />
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <Button onClick={() => setLogModalOpen(false)}>Cancel</Button>
            <Button type="primary" htmlType="submit" loading={logCallMutation.isPending} style={{ background: '#2563eb' }}>
              Save Call Record
            </Button>
          </div>
        </Form>
      </Modal>
    </div>
  );
}
