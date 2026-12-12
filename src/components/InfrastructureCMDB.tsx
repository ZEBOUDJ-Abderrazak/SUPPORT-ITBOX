import React, { useState } from 'react';
import { 
  Table, Tag, Button, Space, Card, Modal, Form, Input, Select, 
  message, Typography, Row, Col, Tabs, Progress, Badge, Tooltip 
} from 'antd';
import { 
  CloudServerOutlined, AppstoreOutlined, EnvironmentOutlined, PlusOutlined, 
  EditOutlined, DeleteOutlined, CheckCircleOutlined, AlertOutlined, SafetyCertificateOutlined 
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { ServerInfrastructure, ApplicationService, LocationSite } from '../types';

const { Title, Text } = Typography;

interface InfrastructureProps {
  darkMode?: boolean;
  defaultTab?: 'servers' | 'applications' | 'locations';
}

export const InfrastructureCMDB: React.FC<InfrastructureProps> = ({ 
  darkMode = false, 
  defaultTab = 'servers' 
}) => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<string>(defaultTab);

  // Modal states
  const [serverModal, setServerModal] = useState(false);
  const [appModal, setAppModal] = useState(false);
  const [locModal, setLocModal] = useState(false);

  const [editingServer, setEditingServer] = useState<ServerInfrastructure | null>(null);
  const [editingApp, setEditingApp] = useState<ApplicationService | null>(null);
  const [editingLoc, setEditingLoc] = useState<LocationSite | null>(null);

  const [serverForm] = Form.useForm();
  const [appForm] = Form.useForm();
  const [locForm] = Form.useForm();

  // Queries
  const { data: servers = [], isLoading: serversLoading } = useQuery<ServerInfrastructure[]>({
    queryKey: ['servers'],
    queryFn: async () => {
      const res = await api.get('/infrastructure/servers');
      return res.data;
    }
  });

  const { data: applications = [], isLoading: appsLoading } = useQuery<ApplicationService[]>({
    queryKey: ['applications'],
    queryFn: async () => {
      const res = await api.get('/infrastructure/applications');
      return res.data;
    }
  });

  const { data: locations = [], isLoading: locsLoading } = useQuery<LocationSite[]>({
    queryKey: ['locations'],
    queryFn: async () => {
      const res = await api.get('/infrastructure/locations');
      return res.data;
    }
  });

  // Server mutations
  const saveServerMutation = useMutation({
    mutationFn: async (val: any) => {
      if (editingServer) return api.put(`/infrastructure/servers/${editingServer.id}`, val);
      return api.post('/infrastructure/servers', val);
    },
    onSuccess: () => {
      message.success('Server configuration saved');
      queryClient.invalidateQueries({ queryKey: ['servers'] });
      setServerModal(false);
      setEditingServer(null);
      serverForm.resetFields();
    }
  });

  const deleteServerMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/infrastructure/servers/${id}`),
    onSuccess: () => {
      message.success('Server removed');
      queryClient.invalidateQueries({ queryKey: ['servers'] });
    }
  });

  // App mutations
  const saveAppMutation = useMutation({
    mutationFn: async (val: any) => {
      if (editingApp) return api.put(`/infrastructure/applications/${editingApp.id}`, val);
      return api.post('/infrastructure/applications', val);
    },
    onSuccess: () => {
      message.success('Application service saved');
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      setAppModal(false);
      setEditingApp(null);
      appForm.resetFields();
    }
  });

  const deleteAppMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/infrastructure/applications/${id}`),
    onSuccess: () => {
      message.success('Application removed');
      queryClient.invalidateQueries({ queryKey: ['applications'] });
    }
  });

  // Location mutations
  const saveLocMutation = useMutation({
    mutationFn: async (val: any) => {
      if (editingLoc) return api.put(`/infrastructure/locations/${editingLoc.id}`, val);
      return api.post('/infrastructure/locations', val);
    },
    onSuccess: () => {
      message.success('Location site saved');
      queryClient.invalidateQueries({ queryKey: ['locations'] });
      setLocModal(false);
      setEditingLoc(null);
      locForm.resetFields();
    }
  });

  const deleteLocMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/infrastructure/locations/${id}`),
    onSuccess: () => {
      message.success('Location removed');
      queryClient.invalidateQueries({ queryKey: ['locations'] });
    }
  });

  // Columns: Servers
  const serverColumns = [
    {
      title: 'Hostname & IP',
      key: 'hostname',
      render: (_: any, r: ServerInfrastructure) => (
        <Space direction="vertical" size={2}>
          <span style={{ fontWeight: 600, fontSize: 14 }}>{r.hostname}</span>
          <Space direction="horizontal" size={6}>
            <Tag color="cyan" style={{ fontFamily: 'monospace', fontSize: 11 }}>{r.ipAddress}</Tag>
            <Tag style={{ fontSize: 10 }}>{r.environment}</Tag>
          </Space>
        </Space>
      )
    },
    {
      title: 'Role & OS',
      key: 'role',
      render: (_: any, r: ServerInfrastructure) => (
        <Space direction="vertical" size={2}>
          <span style={{ fontSize: 13, fontWeight: 500 }}>{r.role}</span>
          <Text type="secondary" style={{ fontSize: 11 }}>{r.os}</Text>
        </Space>
      )
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      render: (st: string) => {
        const colors: Record<string, string> = {
          ONLINE: 'success',
          DEGRADED: 'warning',
          MAINTENANCE: 'processing',
          CRITICAL: 'error'
        };
        return <Badge status={colors[st] as any} text={st} />;
      }
    },
    {
      title: 'Resource Telemetry',
      key: 'telemetry',
      render: (_: any, r: ServerInfrastructure) => (
        <div style={{ width: 140 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10 }}>
            <span>CPU</span>
            <span>{r.cpuUsage || 12}%</span>
          </div>
          <Progress 
            percent={r.cpuUsage || 12} 
            size="small" 
            showInfo={false} 
            strokeColor={(r.cpuUsage || 12) > 80 ? '#ef4444' : '#3b82f6'} 
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, marginTop: 4 }}>
            <span>MEM</span>
            <span>{r.memoryUsage || 45}%</span>
          </div>
          <Progress 
            percent={r.memoryUsage || 45} 
            size="small" 
            showInfo={false} 
            strokeColor={(r.memoryUsage || 45) > 85 ? '#ef4444' : '#10b981'} 
          />
        </div>
      )
    },
    {
      title: 'Location',
      dataIndex: 'location',
      key: 'location',
      render: (loc: string) => <Tag color="geekblue">{loc}</Tag>
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_: any, r: ServerInfrastructure) => (
        <Space direction="horizontal" size={8}>
          <Button 
            size="small" 
            icon={<EditOutlined />} 
            onClick={() => {
              setEditingServer(r);
              serverForm.setFieldsValue(r);
              setServerModal(true);
            }} 
          />
          <Button 
            size="small" 
            danger 
            icon={<DeleteOutlined />} 
            onClick={() => {
              Modal.confirm({
                title: `Remove server ${r.hostname}?`,
                okText: 'Delete',
                okType: 'danger',
                onOk: () => deleteServerMutation.mutate(r.id)
              });
            }} 
          />
        </Space>
      )
    }
  ];

  // Columns: Applications
  const appColumns = [
    {
      title: 'Application & Tier',
      key: 'name',
      render: (_: any, r: ApplicationService) => (
        <Space direction="vertical" size={2}>
          <span style={{ fontWeight: 600, fontSize: 14 }}>{r.name}</span>
          <Space direction="horizontal" size={6}>
            <Tag color={r.tier === 'P0' ? 'red' : r.tier === 'P1' ? 'orange' : 'blue'}>
              Tier {r.tier}
            </Tag>
            <Tag color="purple">{r.category}</Tag>
          </Space>
        </Space>
      )
    },
    {
      title: 'Health Status',
      dataIndex: 'status',
      key: 'status',
      render: (st: string) => {
        const colors: Record<string, string> = {
          HEALTHY: 'success',
          DEGRADED: 'warning',
          DOWN: 'error',
          MAINTENANCE: 'processing'
        };
        return <Badge status={colors[st] as any} text={st} />;
      }
    },
    {
      title: 'SLA Target',
      dataIndex: 'slaTarget',
      key: 'slaTarget',
      render: (sla: string) => <Tag color="green">{sla || '99.9%'}</Tag>
    },
    {
      title: 'Owner Group',
      dataIndex: 'ownerGroup',
      key: 'ownerGroup',
      render: (og: string) => <span style={{ fontSize: 13 }}>{og}</span>
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_: any, r: ApplicationService) => (
        <Space direction="horizontal" size={8}>
          <Button 
            size="small" 
            icon={<EditOutlined />} 
            onClick={() => {
              setEditingApp(r);
              appForm.setFieldsValue(r);
              setAppModal(true);
            }} 
          />
          <Button 
            size="small" 
            danger 
            icon={<DeleteOutlined />} 
            onClick={() => {
              Modal.confirm({
                title: `Remove application ${r.name}?`,
                okText: 'Delete',
                okType: 'danger',
                onOk: () => deleteAppMutation.mutate(r.id)
              });
            }} 
          />
        </Space>
      )
    }
  ];

  // Columns: Locations
  const locColumns = [
    {
      title: 'Site Name & Code',
      key: 'name',
      render: (_: any, r: LocationSite) => (
        <Space direction="vertical" size={2}>
          <span style={{ fontWeight: 600, fontSize: 14 }}>{r.name}</span>
          <Tag color="blue" style={{ fontFamily: 'monospace' }}>{r.code}</Tag>
        </Space>
      )
    },
    {
      title: 'Site Type',
      dataIndex: 'type',
      key: 'type',
      render: (t: string) => <Tag color="geekblue">{t?.replace('_', ' ')}</Tag>
    },
    {
      title: 'Address & City',
      key: 'address',
      render: (_: any, r: LocationSite) => (
        <span>{r.address}, {r.city}, {r.country}</span>
      )
    },
    {
      title: 'Primary Contact',
      dataIndex: 'contactPerson',
      key: 'contactPerson',
      render: (p: string) => <span>{p}</span>
    },
    {
      title: 'Active Incidents',
      dataIndex: 'activeIncidents',
      key: 'activeIncidents',
      render: (inc: number) => (
        <Badge 
          count={inc || 0} 
          showZero 
          style={{ backgroundColor: inc > 0 ? '#ef4444' : '#10b981' }} 
        />
      )
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_: any, r: LocationSite) => (
        <Space direction="horizontal" size={8}>
          <Button 
            size="small" 
            icon={<EditOutlined />} 
            onClick={() => {
              setEditingLoc(r);
              locForm.setFieldsValue(r);
              setLocModal(true);
            }} 
          />
          <Button 
            size="small" 
            danger 
            icon={<DeleteOutlined />} 
            onClick={() => {
              Modal.confirm({
                title: `Remove site ${r.name}?`,
                okText: 'Delete',
                okType: 'danger',
                onOk: () => deleteLocMutation.mutate(r.id)
              });
            }} 
          />
        </Space>
      )
    }
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <Card
        style={{
          borderRadius: 8,
          background: darkMode ? '#131b2e' : '#fff',
          border: `1px solid ${darkMode ? '#1e293b' : '#e2e8f0'}`
        }}
      >
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={[
            {
              key: 'servers',
              label: (
                <Space direction="horizontal" size={6}>
                  <CloudServerOutlined />
                  <span>Servers & Hosts ({servers.length})</span>
                </Space>
              ),
              children: (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
                    <Text type="secondary">
                      Physical and virtual server instances, hypervisors, and industrial OT domain controllers.
                    </Text>
                    <Button 
                      type="primary" 
                      icon={<PlusOutlined />} 
                      onClick={() => {
                        setEditingServer(null);
                        serverForm.resetFields();
                        serverForm.setFieldsValue({ status: 'ONLINE', environment: 'PRODUCTION' });
                        setServerModal(true);
                      }}
                      style={{ background: '#2563eb' }}
                    >
                      Provision Server
                    </Button>
                  </div>
                  <Table 
                    columns={serverColumns} 
                    dataSource={Array.isArray(servers) ? servers : []} 
                    rowKey="id" 
                    loading={serversLoading} 
                    pagination={{ pageSize: 8 }}
                  />
                </div>
              )
            },
            {
              key: 'applications',
              label: (
                <Space direction="horizontal" size={6}>
                  <AppstoreOutlined />
                  <span>Applications & Services ({applications.length})</span>
                </Space>
              ),
              children: (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
                    <Text type="secondary">
                      Core enterprise software, SCADA HMI clusters, databases, and client-facing microservices.
                    </Text>
                    <Button 
                      type="primary" 
                      icon={<PlusOutlined />} 
                      onClick={() => {
                        setEditingApp(null);
                        appForm.resetFields();
                        appForm.setFieldsValue({ status: 'HEALTHY', tier: 'P1', slaTarget: '99.9%' });
                        setAppModal(true);
                      }}
                      style={{ background: '#2563eb' }}
                    >
                      Register Application
                    </Button>
                  </div>
                  <Table 
                    columns={appColumns} 
                    dataSource={Array.isArray(applications) ? applications : []} 
                    rowKey="id" 
                    loading={appsLoading} 
                    pagination={{ pageSize: 8 }}
                  />
                </div>
              )
            },
            {
              key: 'locations',
              label: (
                <Space direction="horizontal" size={6}>
                  <EnvironmentOutlined />
                  <span>Sites & Locations ({locations.length})</span>
                </Space>
              ),
              children: (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
                    <Text type="secondary">
                      Datacenters, manufacturing plants, regional distribution centers, and corporate facilities.
                    </Text>
                    <Button 
                      type="primary" 
                      icon={<PlusOutlined />} 
                      onClick={() => {
                        setEditingLoc(null);
                        locForm.resetFields();
                        locForm.setFieldsValue({ type: 'PLANT' });
                        setLocModal(true);
                      }}
                      style={{ background: '#2563eb' }}
                    >
                      Add Site Location
                    </Button>
                  </div>
                  <Table 
                    columns={locColumns} 
                    dataSource={Array.isArray(locations) ? locations : []} 
                    rowKey="id" 
                    loading={locsLoading} 
                    pagination={{ pageSize: 8 }}
                  />
                </div>
              )
            }
          ]}
        />
      </Card>

      {/* Server Modal */}
      <Modal
        title={editingServer ? `Edit Server: ${editingServer.hostname}` : 'Provision Infrastructure Server'}
        open={serverModal}
        onCancel={() => {
          setServerModal(false);
          setEditingServer(null);
        }}
        footer={null}
        destroyOnHidden
      >
        <Form 
          form={serverForm} 
          layout="vertical" 
          onFinish={(val) => saveServerMutation.mutate(val)}
        >
          <Row gutter={16}>
            <Col span={14}>
              <Form.Item name="hostname" label="Hostname" rules={[{ required: true }]}>
                <Input placeholder="e.g. srv-dc-01.itbox.local" />
              </Form.Item>
            </Col>
            <Col span={10}>
              <Form.Item name="ipAddress" label="IP Address" rules={[{ required: true }]}>
                <Input placeholder="10.10.1.15" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="role" label="Role / Purpose" rules={[{ required: true }]}>
                <Input placeholder="Domain Controller / DB Host" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="os" label="Operating System" rules={[{ required: true }]}>
                <Input placeholder="Windows Server 2022 / RHEL 9" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="environment" label="Environment">
                <Select>
                  <Select.Option value="PRODUCTION">Production</Select.Option>
                  <Select.Option value="STAGING">Staging</Select.Option>
                  <Select.Option value="DISASTER_RECOVERY">Disaster Recovery (DR)</Select.Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="status" label="Status">
                <Select>
                  <Select.Option value="ONLINE">Online</Select.Option>
                  <Select.Option value="DEGRADED">Degraded</Select.Option>
                  <Select.Option value="MAINTENANCE">Maintenance</Select.Option>
                  <Select.Option value="CRITICAL">Critical</Select.Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="location" label="Location / Datacenter">
            <Input placeholder="e.g. Algiers HQ DC - Rack 04" />
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
            <Button onClick={() => setServerModal(false)}>Cancel</Button>
            <Button type="primary" htmlType="submit" loading={saveServerMutation.isPending} style={{ background: '#2563eb' }}>
              Save Server
            </Button>
          </div>
        </Form>
      </Modal>

      {/* App Modal */}
      <Modal
        title={editingApp ? `Edit App: ${editingApp.name}` : 'Register Enterprise Application'}
        open={appModal}
        onCancel={() => {
          setAppModal(false);
          setEditingApp(null);
        }}
        footer={null}
        destroyOnHidden
      >
        <Form 
          form={appForm} 
          layout="vertical" 
          onFinish={(val) => saveAppMutation.mutate(val)}
        >
          <Form.Item name="name" label="Application Name" rules={[{ required: true }]}>
            <Input placeholder="e.g. Wonderware System Platform SCADA" />
          </Form.Item>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="tier" label="Criticality Tier" rules={[{ required: true }]}>
                <Select>
                  <Select.Option value="P0">P0 - Mission Critical</Select.Option>
                  <Select.Option value="P1">P1 - High Business Value</Select.Option>
                  <Select.Option value="P2">P2 - Standard Internal</Select.Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="category" label="Category">
                <Input placeholder="e.g. SCADA / ERP / IAM" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="slaTarget" label="SLA Target">
                <Input placeholder="99.95%" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="ownerGroup" label="Responsible Group">
                <Input placeholder="e.g. SCADA & Industrial Team" />
              </Form.Item>
            </Col>
          </Row>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
            <Button onClick={() => setAppModal(false)}>Cancel</Button>
            <Button type="primary" htmlType="submit" loading={saveAppMutation.isPending} style={{ background: '#2563eb' }}>
              Save Application
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Location Modal */}
      <Modal
        title={editingLoc ? `Edit Site: ${editingLoc.name}` : 'Register Facility Site'}
        open={locModal}
        onCancel={() => {
          setLocModal(false);
          setEditingLoc(null);
        }}
        footer={null}
        destroyOnHidden
      >
        <Form 
          form={locForm} 
          layout="vertical" 
          onFinish={(val) => saveLocMutation.mutate(val)}
        >
          <Row gutter={16}>
            <Col span={16}>
              <Form.Item name="name" label="Facility Site Name" rules={[{ required: true }]}>
                <Input placeholder="e.g. Oran Manufacturing Refinery Plant" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="code" label="Site Code" rules={[{ required: true }]}>
                <Input placeholder="SITE-ORN-01" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="type" label="Site Type" rules={[{ required: true }]}>
                <Select>
                  <Select.Option value="DATACENTER">Datacenter</Select.Option>
                  <Select.Option value="PLANT">Manufacturing Plant</Select.Option>
                  <Select.Option value="OFFICE">Corporate Office</Select.Option>
                  <Select.Option value="WAREHOUSE">Warehouse / Depot</Select.Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="contactPerson" label="On-Site Liaison">
                <Input placeholder="e.g. Karim Belkacem" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="address" label="Street Address">
            <Input placeholder="Zone Industrielle Oued Smar" />
          </Form.Item>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="city" label="City">
                <Input placeholder="Algiers" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="country" label="Country">
                <Input placeholder="Algeria" />
              </Form.Item>
            </Col>
          </Row>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
            <Button onClick={() => setLocModal(false)}>Cancel</Button>
            <Button type="primary" htmlType="submit" loading={saveLocMutation.isPending} style={{ background: '#2563eb' }}>
              Save Location
            </Button>
          </div>
        </Form>
      </Modal>
    </div>
  );
};

export default InfrastructureCMDB;
