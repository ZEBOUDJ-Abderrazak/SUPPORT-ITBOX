import { useState } from 'react';
import {
  Table, Card, Button, Tag, Space, Modal, Form, Input, Select,
  Typography, Row, Col, Statistic, Progress, notification, Popconfirm
} from 'antd';
import {
  DesktopOutlined, PlusOutlined, HddOutlined, SafetyCertificateOutlined,
  CheckCircleOutlined, ExclamationCircleOutlined, SearchOutlined,
  BarcodeOutlined, GlobalOutlined, FilterOutlined
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { ITAsset, CustomerOrganization } from '../types';

const { Title, Text } = Typography;

interface AssetRegisterProps {
  darkMode?: boolean;
}

export default function AssetRegister({ darkMode }: AssetRegisterProps) {
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('ALL');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<ITAsset | null>(null);
  const [form] = Form.useForm();
  const queryClient = useQueryClient();

  const { data: assets = [], isLoading } = useQuery<ITAsset[]>({
    queryKey: ['assets'],
    queryFn: async () => (await api.get('/assets')).data,
  });

  const { data: organizations = [] } = useQuery<CustomerOrganization[]>({
    queryKey: ['customers'],
    queryFn: async () => (await api.get('/customers')).data,
  });

  const createMutation = useMutation({
    mutationFn: (values: any) => api.post('/assets', values),
    onSuccess: () => {
      notification.success({ message: 'Success', description: 'Asset registered in CMDB successfully!' });
      setCreateModalOpen(false);
      form.resetFields();
      queryClient.invalidateQueries({ queryKey: ['assets'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/assets/${id}`),
    onSuccess: () => {
      notification.success({ message: 'Success', description: 'Asset removed from register' });
      queryClient.invalidateQueries({ queryKey: ['assets'] });
      setSelectedAsset(null);
    }
  });

  const filteredAssets = assets.filter(a => {
    if (filterType !== 'ALL' && a.type !== filterType) return false;
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      a.name.toLowerCase().includes(q) ||
      a.assetTag.toLowerCase().includes(q) ||
      a.manufacturer.toLowerCase().includes(q) ||
      a.model.toLowerCase().includes(q) ||
      (a.ipAddress && a.ipAddress.includes(q)) ||
      (a.serialNumber && a.serialNumber.toLowerCase().includes(q))
    );
  });

  const typeConfig: Record<string, { color: string; label: string }> = {
    FIREWALL: { color: 'red', label: 'Perimeter Firewall' },
    SERVER: { color: 'blue', label: 'Host / Server' },
    SWITCH: { color: 'cyan', label: 'Industrial Switch' },
    WORKSTATION: { color: 'green', label: 'Workstation' },
    CCTV: { color: 'purple', label: 'CCTV / NVR' },
    ROUTER: { color: 'geekblue', label: 'Router' },
    PRINTER: { color: 'orange', label: 'Network Printer' },
    LICENSE: { color: 'gold', label: 'Software License' },
  };

  const columns = [
    {
      title: 'Asset Tag & Name',
      key: 'name',
      render: (_: any, record: ITAsset) => (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#2563eb', background: darkMode ? 'rgba(37,99,235,0.2)' : '#eff6ff', padding: '2px 6px', borderRadius: 4 }}>
              {record.assetTag}
            </span>
            <Tag color={typeConfig[record.type]?.color || 'blue'} style={{ fontSize: 11 }}>
              {typeConfig[record.type]?.label || record.type}
            </Tag>
          </div>
          <div style={{ fontWeight: 600, fontSize: 14, color: darkMode ? '#f8fafc' : '#0f172a', marginTop: 4 }}>
            {record.name}
          </div>
          <div style={{ fontSize: 12, color: '#64748b' }}>
            {record.manufacturer} {record.model} • SN: {record.serialNumber}
          </div>
        </div>
      ),
    },
    {
      title: 'Network / Location',
      key: 'network',
      render: (_: any, record: ITAsset) => (
        <div>
          {record.ipAddress && (
            <div style={{ fontSize: 12, fontFamily: 'monospace', color: darkMode ? '#93c5fd' : '#1d4ed8' }}>
              <GlobalOutlined style={{ marginRight: 4 }} />
              {record.ipAddress}
            </div>
          )}
          <span style={{ fontSize: 12, color: '#64748b' }}>{record.location}</span>
        </div>
      ),
    },
    {
      title: 'Health Score',
      key: 'health',
      render: (_: any, record: ITAsset) => {
        const score = record.healthScore ?? 100;
        let strokeColor = '#10b981';
        if (score < 70) strokeColor = '#ef4444';
        else if (score < 85) strokeColor = '#f59e0b';
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, width: 140 }}>
            <Progress percent={score} size="small" strokeColor={strokeColor} />
          </div>
        );
      },
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      render: (st: string) => {
        const colors: Record<string, string> = {
          OPERATIONAL: 'success',
          DEGRADED: 'warning',
          MAINTENANCE: 'processing',
          OFFLINE: 'error',
          RETIRED: 'default',
        };
        return <Tag color={colors[st] || 'default'}>{st}</Tag>;
      },
    },
    {
      title: 'Warranty Expiry',
      dataIndex: 'warrantyExpiry',
      key: 'warrantyExpiry',
      render: (w: string) => (
        <span style={{ fontSize: 12, color: darkMode ? '#94a3b8' : '#64748b' }}>
          {w || 'Active Warranty'}
        </span>
      ),
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_: any, record: ITAsset) => (
        <Popconfirm
          title="Delete this asset?"
          onConfirm={() => deleteMutation.mutate(record.id)}
          okText="Yes"
          cancelText="No"
        >
          <Button size="small" danger type="text">
            Remove
          </Button>
        </Popconfirm>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <Title level={4} style={{ margin: 0, color: darkMode ? '#f8fafc' : '#0f172a' }}>
            <DesktopOutlined style={{ marginRight: 8, color: '#2563eb' }} />
            IT & OT Asset Register (CMDB)
          </Title>
          <Text type="secondary" style={{ fontSize: 13 }}>
            Full configuration database of servers, switches, firewalls, medical workstations, and industrial controllers.
          </Text>
        </div>
        <Space>
          <Select value={filterType} onChange={setFilterType} style={{ width: 160 }}>
            <Select.Option value="ALL">All Types</Select.Option>
            <Select.Option value="SERVER">Servers</Select.Option>
            <Select.Option value="FIREWALL">Firewalls</Select.Option>
            <Select.Option value="SWITCH">Switches</Select.Option>
            <Select.Option value="WORKSTATION">Workstations</Select.Option>
            <Select.Option value="CCTV">CCTV & NVR</Select.Option>
          </Select>
          <Input
            prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
            placeholder="Search Tag, Model, IP, Serial..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ width: 260, borderRadius: 8 }}
            allowClear
          />
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setCreateModalOpen(true)}
            style={{ background: '#2563eb', borderColor: '#2563eb', borderRadius: 8 }}
          >
            Register Asset
          </Button>
        </Space>
      </div>

      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 12, background: darkMode ? '#1e293b' : '#fff' }}>
            <Statistic title="Total Registered Assets" value={assets.length} prefix={<HddOutlined />} valueStyle={{ color: '#2563eb' }} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 12, background: darkMode ? '#1e293b' : '#fff' }}>
            <Statistic title="Operational" value={assets.filter(a => a.status === 'OPERATIONAL').length} prefix={<CheckCircleOutlined />} valueStyle={{ color: '#16a34a' }} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 12, background: darkMode ? '#1e293b' : '#fff' }}>
            <Statistic title="Needs Attention" value={assets.filter(a => ['DEGRADED', 'OFFLINE'].includes(a.status)).length} prefix={<ExclamationCircleOutlined />} valueStyle={{ color: '#dc2626' }} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 12, background: darkMode ? '#1e293b' : '#fff' }}>
            <Statistic
              title="Active Warranties"
              value={assets.filter(a => a.warrantyExpiry && new Date(a.warrantyExpiry).getTime() > Date.now()).length}
              prefix={<SafetyCertificateOutlined />}
              valueStyle={{ color: '#2563eb' }}
            />
          </Card>
        </Col>
      </Row>

      <Table
        dataSource={Array.isArray(filteredAssets) ? filteredAssets : []}
        columns={columns}
        rowKey="id"
        loading={isLoading}
        pagination={{ pageSize: 8 }}
        style={{ borderRadius: 12, overflow: 'hidden' }}
      />

      {/* Register Asset Modal */}
      <Modal
        title={<div style={{ fontWeight: 700, fontSize: 18 }}>Register New Asset to CMDB</div>}
        open={createModalOpen}
        onCancel={() => setCreateModalOpen(false)}
        footer={null}
        width={680}
      >
        <Form form={form} layout="vertical" onFinish={createMutation.mutate} style={{ marginTop: 12 }}>
          <Row gutter={16}>
            <Col span={14}>
              <Form.Item name="name" label="Asset Friendly Name" rules={[{ required: true }]}>
                <Input placeholder="e.g. Dell PowerEdge R750 PACS Host" />
              </Form.Item>
            </Col>
            <Col span={10}>
              <Form.Item name="type" label="Asset Classification" initialValue="SERVER">
                <Select>
                  <Select.Option value="SERVER">Server / Host</Select.Option>
                  <Select.Option value="FIREWALL">Perimeter Firewall</Select.Option>
                  <Select.Option value="SWITCH">Managed Switch</Select.Option>
                  <Select.Option value="WORKSTATION">Workstation / Desktop</Select.Option>
                  <Select.Option value="LAPTOP">Laptop / Mobile Node</Select.Option>
                  <Select.Option value="CCTV">CCTV / NVR</Select.Option>
                  <Select.Option value="PRINTER">Network Printer</Select.Option>
                  <Select.Option value="IP_PHONE">IP Telephony Phone</Select.Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="organizationId" label="Customer Organization" rules={[{ required: true }]}>
                <Select placeholder="Assign to customer">
                  {organizations.map(o => (
                    <Select.Option key={o.id} value={o.id}>{o.name}</Select.Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="location" label="Physical Location" rules={[{ required: true }]}>
                <Input placeholder="e.g. Server Room Rack A1, Datacenter" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={8}>
              <Form.Item name="manufacturer" label="Manufacturer" rules={[{ required: true }]}>
                <Input placeholder="Dell, Cisco, Fortinet, HP..." />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="model" label="Model Number" rules={[{ required: true }]}>
                <Input placeholder="e.g. Catalyst 9300" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="serialNumber" label="Serial Number (S/N)" rules={[{ required: true }]}>
                <Input placeholder="S/N from chassis tag" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={8}>
              <Form.Item name="ipAddress" label="Static IP Address">
                <Input placeholder="192.168.1.10" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="macAddress" label="MAC Address">
                <Input placeholder="00:1A:2B:3C:4D:5E" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="healthScore" label="Health Score (%)" initialValue={100}>
                <Input type="number" min={0} max={100} />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="warrantyExpiry" label="Warranty Expiry Date" initialValue="2027-12-31">
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="status" label="Initial Status" initialValue="OPERATIONAL">
                <Select>
                  <Select.Option value="OPERATIONAL">Operational</Select.Option>
                  <Select.Option value="DEGRADED">Degraded</Select.Option>
                  <Select.Option value="MAINTENANCE">In Maintenance</Select.Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <Button onClick={() => setCreateModalOpen(false)}>Cancel</Button>
            <Button type="primary" htmlType="submit" loading={createMutation.isPending} style={{ background: '#2563eb' }}>
              Save Asset
            </Button>
          </div>
        </Form>
      </Modal>
    </div>
  );
}
