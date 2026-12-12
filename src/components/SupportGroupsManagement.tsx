import React, { useState } from 'react';
import { 
  Table, Tag, Button, Space, Card, Modal, Form, Input, Select, 
  message, Typography, Row, Col, Statistic, Tooltip, Badge, Avatar
} from 'antd';
import { 
  TeamOutlined, PlusOutlined, EditOutlined, DeleteOutlined, 
  CheckCircleOutlined, ClockCircleOutlined, UserOutlined, SafetyCertificateOutlined 
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { SupportGroup } from '../types';

const { Title, Text, Paragraph } = Typography;

interface SupportGroupsProps {
  darkMode?: boolean;
}

export const SupportGroupsManagement: React.FC<SupportGroupsProps> = ({ darkMode = false }) => {
  const queryClient = useQueryClient();
  const [modalVisible, setModalVisible] = useState(false);
  const [editingGroup, setEditingGroup] = useState<SupportGroup | null>(null);
  const [form] = Form.useForm();

  const { data: groups = [], isLoading } = useQuery<SupportGroup[]>({
    queryKey: ['supportGroups'],
    queryFn: async () => {
      const res = await api.get('/support-groups');
      return res.data;
    }
  });

  const { data: users = [] } = useQuery<any[]>({
    queryKey: ['users'],
    queryFn: async () => {
      const res = await api.get('/users');
      return res.data;
    }
  });

  const saveMutation = useMutation({
    mutationFn: async (values: any) => {
      if (editingGroup) {
        return api.put(`/support-groups/${editingGroup.id}`, values);
      }
      return api.post('/support-groups', values);
    },
    onSuccess: () => {
      message.success(editingGroup ? 'Support Group updated' : 'Support Group created');
      queryClient.invalidateQueries({ queryKey: ['supportGroups'] });
      setModalVisible(false);
      setEditingGroup(null);
      form.resetFields();
    },
    onError: () => {
      message.error('Failed to save support group');
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return api.delete(`/support-groups/${id}`);
    },
    onSuccess: () => {
      message.success('Support group removed');
      queryClient.invalidateQueries({ queryKey: ['supportGroups'] });
    }
  });

  const handleOpenEdit = (group?: SupportGroup) => {
    if (group) {
      setEditingGroup(group);
      form.setFieldsValue({
        name: group.name,
        code: group.code,
        tier: group.tier,
        leadAgent: group.leadAgent,
        description: group.description,
        slaTargetHours: group.slaTargetHours,
        coverage: group.coverage,
        active: group.active
      });
    } else {
      setEditingGroup(null);
      form.resetFields();
      form.setFieldsValue({
        tier: 'TIER_1',
        slaTargetHours: 4,
        coverage: '24/7',
        active: true
      });
    }
    setModalVisible(true);
  };

  const columns = [
    {
      title: 'Group Name & Code',
      key: 'name',
      render: (_: any, record: SupportGroup) => (
        <Space direction="vertical" size={2}>
          <Space direction="horizontal" size={8}>
            <span style={{ fontWeight: 600, fontSize: 14 }}>{record.name}</span>
            <Tag color="geekblue" style={{ fontFamily: 'monospace', fontSize: 11 }}>
              {record.code}
            </Tag>
          </Space>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {record.description}
          </Text>
        </Space>
      )
    },
    {
      title: 'Support Tier',
      dataIndex: 'tier',
      key: 'tier',
      render: (tier: string) => {
        const colors: Record<string, string> = {
          TIER_1: 'blue',
          L1: 'blue',
          TIER_2: 'purple',
          L2: 'purple',
          TIER_3: 'volcano',
          L3: 'volcano',
          ESCALATION: 'red',
          SPECIALIST: 'red'
        };
        return (
          <Tag color={colors[tier] || 'default'} style={{ fontWeight: 600 }}>
            {tier?.replace('_', ' ')}
          </Tag>
        );
      }
    },
    {
      title: 'Group Lead',
      dataIndex: 'leadAgent',
      key: 'leadAgent',
      render: (lead: string) => (
        <Space direction="horizontal" size={8}>
          <Avatar size="small" icon={<UserOutlined />} style={{ backgroundColor: '#2563eb' }} />
          <span style={{ fontSize: 13, fontWeight: 500 }}>{lead || 'Unassigned'}</span>
        </Space>
      )
    },
    {
      title: 'Members',
      key: 'members',
      render: (_: any, record: SupportGroup) => (
        <Badge 
          count={record.members?.length || record.agentCount || 0} 
          showZero 
          style={{ backgroundColor: '#3b82f6', color: '#fff' }} 
        />
      )
    },
    {
      title: 'SLA Target',
      dataIndex: 'slaTargetHours',
      key: 'slaTargetHours',
      render: (hours: number, r: SupportGroup) => (
        <Space direction="horizontal" size={4}>
          <ClockCircleOutlined style={{ color: '#f59e0b' }} />
          <span>{hours || r.slaHours || 4}h resolution</span>
        </Space>
      )
    },
    {
      title: 'Coverage',
      dataIndex: 'coverage',
      key: 'coverage',
      render: (cov: string) => (
        <Tag color={cov === '24/7' ? 'green' : 'cyan'}>
          {cov || '24/7'}
        </Tag>
      )
    },
    {
      title: 'Status',
      dataIndex: 'active',
      key: 'active',
      render: (active: boolean, r: SupportGroup) => (
        <Badge 
          status={(active ?? r.isActive ?? true) ? 'success' : 'default'} 
          text={(active ?? r.isActive ?? true) ? 'Active' : 'Inactive'} 
        />
      )
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_: any, record: SupportGroup) => (
        <Space direction="horizontal" size={8}>
          <Button 
            size="small" 
            icon={<EditOutlined />} 
            onClick={() => handleOpenEdit(record)} 
          />
          <Button 
            size="small" 
            danger 
            icon={<DeleteOutlined />} 
            onClick={() => {
              Modal.confirm({
                title: `Remove ${record.name}?`,
                content: 'This will remove the support group routing.',
                okText: 'Delete',
                okType: 'danger',
                onOk: () => deleteMutation.mutate(record.id)
              });
            }} 
          />
        </Space>
      )
    }
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Overview Metric Row */}
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} md={6}>
          <Card 
            size="small" 
            style={{ 
              borderRadius: 8, 
              background: darkMode ? '#131b2e' : '#fff',
              border: `1px solid ${darkMode ? '#1e293b' : '#e2e8f0'}`
            }}
          >
            <Statistic 
              title={<span style={{ color: darkMode ? '#94a3b8' : '#64748b', fontSize: 12 }}>TOTAL SUPPORT GROUPS</span>}
              value={groups.length}
              prefix={<TeamOutlined style={{ color: '#3b82f6' }} />}
              valueStyle={{ color: darkMode ? '#fff' : '#0f172a', fontWeight: 700 }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card 
            size="small" 
            style={{ 
              borderRadius: 8, 
              background: darkMode ? '#131b2e' : '#fff',
              border: `1px solid ${darkMode ? '#1e293b' : '#e2e8f0'}`
            }}
          >
            <Statistic 
              title={<span style={{ color: darkMode ? '#94a3b8' : '#64748b', fontSize: 12 }}>TIER 1 FIRST LINE</span>}
              value={groups.filter(g => g.tier === 'TIER_1' || g.tier === 'L1').length}
              prefix={<CheckCircleOutlined style={{ color: '#10b981' }} />}
              valueStyle={{ color: darkMode ? '#fff' : '#0f172a', fontWeight: 700 }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card 
            size="small" 
            style={{ 
              borderRadius: 8, 
              background: darkMode ? '#131b2e' : '#fff',
              border: `1px solid ${darkMode ? '#1e293b' : '#e2e8f0'}`
            }}
          >
            <Statistic 
              title={<span style={{ color: darkMode ? '#94a3b8' : '#64748b', fontSize: 12 }}>CRITICAL / ESCALATION</span>}
              value={groups.filter(g => g.tier === 'ESCALATION' || g.tier === 'SPECIALIST').length}
              prefix={<SafetyCertificateOutlined style={{ color: '#ef4444' }} />}
              valueStyle={{ color: darkMode ? '#fff' : '#0f172a', fontWeight: 700 }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card 
            size="small" 
            style={{ 
              borderRadius: 8, 
              background: darkMode ? '#131b2e' : '#fff',
              border: `1px solid ${darkMode ? '#1e293b' : '#e2e8f0'}`
            }}
          >
            <Statistic 
              title={<span style={{ color: darkMode ? '#94a3b8' : '#64748b', fontSize: 12 }}>24/7 COVERAGE GROUPS</span>}
              value={groups.filter(g => (g.coverage === '24/7' || g.description?.includes('24/7'))).length}
              prefix={<ClockCircleOutlined style={{ color: '#8b5cf6' }} />}
              valueStyle={{ color: darkMode ? '#fff' : '#0f172a', fontWeight: 700 }}
            />
          </Card>
        </Col>
      </Row>

      {/* Main Table Card */}
      <Card
        title={
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Space direction="horizontal" size={8}>
              <TeamOutlined style={{ color: '#3b82f6', fontSize: 18 }} />
              <span style={{ fontWeight: 700, fontSize: 16 }}>Support Groups & Assignment Routing</span>
            </Space>
            <Button 
              type="primary" 
              icon={<PlusOutlined />} 
              onClick={() => handleOpenEdit()}
              style={{ background: '#2563eb', borderRadius: 6 }}
            >
              Add Support Group
            </Button>
          </div>
        }
        style={{
          borderRadius: 8,
          background: darkMode ? '#131b2e' : '#fff',
          border: `1px solid ${darkMode ? '#1e293b' : '#e2e8f0'}`
        }}
      >
        <Table 
          columns={columns}
          dataSource={Array.isArray(groups) ? groups : []}
          rowKey="id"
          loading={isLoading}
          pagination={{ pageSize: 8 }}
          size="middle"
        />
      </Card>

      {/* Add / Edit Modal */}
      <Modal
        title={editingGroup ? `Edit ${editingGroup.name}` : 'New Support Group'}
        open={modalVisible}
        onCancel={() => {
          setModalVisible(false);
          setEditingGroup(null);
        }}
        footer={null}
        destroyOnHidden
      >
        <Form 
          form={form} 
          layout="vertical" 
          onFinish={(values) => saveMutation.mutate(values)}
          style={{ marginTop: 16 }}
        >
          <Row gutter={16}>
            <Col span={16}>
              <Form.Item name="name" label="Group Name" rules={[{ required: true, message: 'Group name is required' }]}>
                <Input placeholder="e.g. SCADA & Industrial Automation" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="code" label="Code" rules={[{ required: true, message: 'Code is required' }]}>
                <Input placeholder="e.g. SG-SCADA" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="tier" label="Support Tier" rules={[{ required: true }]}>
                <Select>
                  <Select.Option value="TIER_1">Tier 1 - First Contact Resolution</Select.Option>
                  <Select.Option value="TIER_2">Tier 2 - Advanced Specialist</Select.Option>
                  <Select.Option value="TIER_3">Tier 3 - Systems & Core Engineering</Select.Option>
                  <Select.Option value="ESCALATION">Escalation & Critical Incident Team</Select.Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="leadAgent" label="Team Lead">
                <Select placeholder="Select team lead">
                  {users.map(u => (
                    <Select.Option key={u.id} value={u.fullName || u.email}>
                      {u.fullName || u.email} ({u.role})
                    </Select.Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="slaTargetHours" label="Target SLA (Hours)" rules={[{ required: true }]}>
                <Input type="number" min={1} max={72} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="coverage" label="Coverage Schedule" rules={[{ required: true }]}>
                <Select>
                  <Select.Option value="24/7">24/7 High-Availability</Select.Option>
                  <Select.Option value="8x5 Business">8x5 Standard Business Hours</Select.Option>
                  <Select.Option value="On-Call Escort">On-Call Emergency Standby</Select.Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="description" label="Scope & Responsibilities">
            <Input.TextArea rows={3} placeholder="Describe the technology stack, hardware, or services this group manages..." />
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 24 }}>
            <Button onClick={() => setModalVisible(false)}>
              Cancel
            </Button>
            <Button 
              type="primary" 
              htmlType="submit" 
              loading={saveMutation.isPending}
              style={{ background: '#2563eb' }}
            >
              {editingGroup ? 'Save Changes' : 'Create Group'}
            </Button>
          </div>
        </Form>
      </Modal>
    </div>
  );
};

export default SupportGroupsManagement;
