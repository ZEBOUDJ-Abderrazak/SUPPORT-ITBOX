import React, { useState } from 'react';
import { 
  Table, Tag, Button, Space, Card, Modal, Form, Input, Select, 
  message, Typography, Row, Col, Badge, Avatar, Switch, Tooltip, Statistic, InputNumber 
} from 'antd';
import { 
  UserOutlined, TeamOutlined, PlusOutlined, EditOutlined, 
  LockOutlined, UnlockOutlined, MailOutlined, SafetyCertificateOutlined,
  CrownOutlined, StarFilled, StarOutlined
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';

const { Text } = Typography;

interface UsersDirectoryProps {
  darkMode?: boolean;
  filterRole?: 'AGENT' | 'USER' | 'ADMIN' | 'ALL';
  onViewUserTickets?: (userId: string | number) => void;
}

export const UsersDirectory: React.FC<UsersDirectoryProps> = ({ 
  darkMode = false, 
  filterRole = 'ALL',
  onViewUserTickets 
}) => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedRole, setSelectedRole] = useState<string>(filterRole);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingUser, setEditingUser] = useState<any | null>(null);
  
  // Agent Fidelity Modal state
  const [fidelityModalUser, setFidelityModalUser] = useState<any | null>(null);
  const [fidelityForm] = Form.useForm();

  // Agent Level Change state
  const [levelModalUser, setLevelModalUser] = useState<any | null>(null);
  const [levelForm] = Form.useForm();

  const [form] = Form.useForm();

  const { data: users = [], isLoading } = useQuery<any[]>({
    queryKey: ['users'],
    queryFn: async () => {
      const res = await api.get('/users');
      return Array.isArray(res.data) ? res.data : [];
    }
  });

  const { data: departments = [] } = useQuery<any[]>({
    queryKey: ['departments'],
    queryFn: async () => {
      const res = await api.get('/admin/departments');
      return Array.isArray(res.data) ? res.data : [];
    }
  });

  const { data: supportGroups = [] } = useQuery<any[]>({
    queryKey: ['supportGroups'],
    queryFn: async () => {
      const res = await api.get('/support-groups');
      return Array.isArray(res.data) ? res.data : [];
    }
  });

  const { data: organizations = [] } = useQuery<any[]>({
    queryKey: ['organizations'],
    queryFn: async () => {
      const res = await api.get('/customers');
      return Array.isArray(res.data) ? res.data : [];
    }
  });

  const saveMutation = useMutation({
    mutationFn: async (values: any) => {
      if (editingUser) {
        return api.put(`/users/${editingUser.id}`, values);
      }
      return api.post('/users', values);
    },
    onSuccess: () => {
      message.success(editingUser ? 'User updated' : 'User created successfully');
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setModalVisible(false);
      setEditingUser(null);
      form.resetFields();
    },
    onError: (err: any) => {
      message.error(err?.response?.data?.error || 'Failed to save user');
    }
  });

  const toggleBlockMutation = useMutation({
    mutationFn: async ({ id, isBlocked }: { id: string | number; isBlocked: boolean }) => {
      return api.put(`/users/${id}`, { isBlocked });
    },
    onSuccess: () => {
      message.success('Account status updated');
      queryClient.invalidateQueries({ queryKey: ['users'] });
    }
  });

  const updateAgentLevelMutation = useMutation({
    mutationFn: async ({ id, level, workloadLimit }: { id: string | number; level: number; workloadLimit?: number }) => {
      return api.patch(`/users/${id}/agent-level`, { level, workloadLimit });
    },
    onSuccess: (res: any) => {
      message.success(res.data?.message || 'Agent tier and capacity updated');
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setLevelModalUser(null);
      levelForm.resetFields();
    },
    onError: (err: any) => {
      message.error(err?.response?.data?.error || 'Failed to update agent tier');
    }
  });

  const updateClientFidelityMutation = useMutation({
    mutationFn: async ({ id, isClientFidelity, organizationId, csatScore }: any) => {
      return api.patch(`/users/${id}/client-fidelity`, {
        isClientFidelity,
        organizationId,
        csatScore
      });
    },
    onSuccess: (res: any) => {
      message.success(res.data?.message || 'Client Fidelity agent status updated successfully');
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setFidelityModalUser(null);
      fidelityForm.resetFields();
    },
    onError: (err: any) => {
      message.error(err?.response?.data?.error || 'Failed to update Client Fidelity status');
    }
  });

  const isAgentRole = (role: string) => {
    return ['AGENT', 'AGENT_L1', 'AGENT_L2', 'AGENT_L3', 'DEPT_MANAGER', 'FIELD_TECH'].includes(role);
  };

  const safeUsers = Array.isArray(users) ? users : [];
  const safeDepartments = Array.isArray(departments) ? departments : [];
  const safeOrganizations = Array.isArray(organizations) ? organizations : [];

  const filteredUsers = safeUsers.filter((u) => {
    if (selectedRole !== 'ALL') {
      if (selectedRole === 'AGENT' && !isAgentRole(u.role)) return false;
      else if (selectedRole === 'ADMIN' && u.role !== 'ADMIN' && u.role !== 'SUPER_ADMIN') return false;
      else if (selectedRole === 'USER' && !['USER', 'CLIENT', 'CLIENT_USER', 'CLIENT_ADMIN'].includes(u.role)) return false;
      else if (!['AGENT', 'ADMIN', 'USER'].includes(selectedRole) && u.role !== selectedRole) return false;
    }
    if (search) {
      const q = search.toLowerCase();
      const matchName = u.fullName?.toLowerCase().includes(q);
      const matchEmail = u.email?.toLowerCase().includes(q);
      const matchDept = u.defaultDept?.name?.toLowerCase().includes(q) || u.department?.name?.toLowerCase().includes(q);
      return matchName || matchEmail || matchDept;
    }
    return true;
  });

  const handleOpenEdit = (user?: any) => {
    if (user) {
      setEditingUser(user);
      form.setFieldsValue({
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        defaultDeptId: user.defaultDeptId || user.departmentId,
        organizationId: user.organizationId,
        supportGroupId: user.supportGroupId,
        workloadLimit: user.workloadLimit || 10,
        phone: user.phone,
        isBlocked: user.isBlocked
      });
    } else {
      setEditingUser(null);
      form.resetFields();
      form.setFieldsValue({
        role: selectedRole !== 'ALL' && selectedRole !== 'AGENT' ? selectedRole : 'CLIENT_USER',
        workloadLimit: 10,
        isBlocked: false
      });
    }
    setModalVisible(true);
  };

  const handleOpenLevelModal = (user: any) => {
    setLevelModalUser(user);
    levelForm.setFieldsValue({
      level: user.agentLevel || (user.role === 'AGENT_L3' ? 3 : user.role === 'AGENT_L1' ? 1 : 2),
      workloadLimit: user.workloadLimit || 10,
    });
  };

  const handleOpenFidelityModal = (user: any) => {
    setFidelityModalUser(user);
    fidelityForm.setFieldsValue({
      isClientFidelity: !!user.isClientFidelity,
      organizationId: user.fidelityOrgId || user.organizationId || (safeOrganizations[0]?.id || ''),
      csatScore: user.fidelityRating || user.csatScore || 98
    });
  };

  const columns = [
    {
      title: 'User / Engineer',
      key: 'name',
      render: (_: any, r: any) => (
        <Space direction="horizontal" size={12}>
          <Avatar 
            style={{ 
              backgroundColor: r.role === 'ADMIN' || r.role === 'SUPER_ADMIN' 
                ? '#7c3aed' 
                : r.role === 'AGENT_L3' 
                ? '#db2777'
                : r.role === 'AGENT_L2'
                ? '#2563eb'
                : r.role === 'AGENT_L1'
                ? '#0891b2'
                : '#059669',
              fontWeight: 700
            }}
          >
            {r.fullName ? r.fullName.charAt(0).toUpperCase() : r.email.charAt(0).toUpperCase()}
          </Avatar>
          <Space direction="vertical" size={2}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 600, fontSize: 14 }}>{r.fullName || 'Unnamed'}</span>
              {r.isClientFidelity && (
                <Tag color="gold" icon={<StarFilled />} style={{ fontSize: 11, fontWeight: 700, borderRadius: 4 }}>
                  VIP Fidelity
                </Tag>
              )}
            </div>
            <span style={{ fontSize: 12, color: darkMode ? '#94a3b8' : '#64748b' }}>
              <MailOutlined style={{ marginRight: 4 }} />
              {r.email}
            </span>
          </Space>
        </Space>
      )
    },
    {
      title: 'Role & Tier',
      key: 'roleLevel',
      render: (_: any, r: any) => {
        const isAgent = isAgentRole(r.role);
        const level = r.agentLevel || (r.role === 'AGENT_L3' ? 3 : r.role === 'AGENT_L1' ? 1 : (r.role === 'AGENT_L2' ? 2 : 1));

        return (
          <Space direction="vertical" size={4}>
            <div>
              {r.role === 'SUPER_ADMIN' && <Tag color="magenta">SUPER ADMIN</Tag>}
              {r.role === 'ADMIN' && <Tag color="purple">SYSTEM ADMIN</Tag>}
              {r.role === 'FINANCE' && <Tag color="gold">FINANCE</Tag>}
              {r.role === 'AUDITOR' && <Tag color="orange">AUDITOR</Tag>}
              {r.role === 'DEPT_MANAGER' && <Tag color="geekblue">DEPT MANAGER</Tag>}
              {r.role === 'AGENT_L3' && <Tag color="magenta">AGENT L3</Tag>}
              {r.role === 'AGENT_L2' && <Tag color="blue">AGENT L2</Tag>}
              {r.role === 'AGENT_L1' && <Tag color="cyan">AGENT L1</Tag>}
              {r.role === 'FIELD_TECH' && <Tag color="cyan">FIELD TECH</Tag>}
              {r.role === 'TELEPHONY_OPERATOR' && <Tag color="blue">TELEPHONY</Tag>}
              {r.role === 'API_SERVICE' && <Tag color="default">API SERVICE</Tag>}
              {r.role === 'CLIENT_ADMIN' && <Tag color="green">CLIENT ADMIN</Tag>}
              {(r.role === 'CLIENT_USER' || r.role === 'USER' || r.role === 'CLIENT') && <Tag color="green">CLIENT USER</Tag>}
            </div>

            {isAgent && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {level === 3 ? (
                  <Tag color="magenta" icon={<CrownOutlined />} style={{ fontWeight: 700 }}>
                    L3 Principal Architect
                  </Tag>
                ) : level === 2 ? (
                  <Tag color="blue" style={{ fontWeight: 600 }}>
                    L2 Senior Specialist
                  </Tag>
                ) : (
                  <Tag color="cyan" style={{ fontWeight: 600 }}>
                    L1 Junior Triage
                  </Tag>
                )}
                <Tooltip title="Adjust tier & workload capacity">
                  <Button 
                    size="small" 
                    type="link" 
                    style={{ padding: '0 4px', fontSize: 12, color: '#38bdf8' }}
                    onClick={() => handleOpenLevelModal(r)}
                  >
                    Tier
                  </Button>
                </Tooltip>
              </div>
            )}
          </Space>
        );
      }
    },
    {
      title: 'Department',
      key: 'dept',
      render: (_: any, r: any) => {
        const dept = safeDepartments.find(d => d.id === r.defaultDeptId || d.id === r.departmentId) || r.defaultDept;
        return dept ? <Tag color="cyan">{dept.name}</Tag> : <Text type="secondary">Global</Text>;
      }
    },
    {
      title: 'Client Fidelity (VIP)',
      key: 'fidelity',
      render: (_: any, r: any) => {
        if (!isAgentRole(r.role)) return <Text type="secondary">—</Text>;
        
        return (
          <Space direction="vertical" size={2}>
            {r.isClientFidelity ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span className="tabular-nums" style={{ fontSize: 12, color: '#eab308', fontWeight: 700 }}>
                  {r.fidelityRating || r.csatScore || 98}% CSAT
                </span>
                <span style={{ fontSize: 11, color: darkMode ? '#94a3b8' : '#64748b' }}>
                  Auto-routed VIP owner
                </span>
              </div>
            ) : (
              <span style={{ fontSize: 12, color: darkMode ? '#64748b' : '#94a3b8' }}>Standard</span>
            )}
            <Button
              size="small"
              type="dashed"
              icon={r.isClientFidelity ? <StarFilled style={{ color: '#eab308' }} /> : <StarOutlined />}
              onClick={() => handleOpenFidelityModal(r)}
              style={{ fontSize: 11, height: 22, padding: '0 8px' }}
            >
              {r.isClientFidelity ? 'Manage VIP' : 'Assign VIP'}
            </Button>
          </Space>
        );
      }
    },
    {
      title: 'Workload Capacity',
      key: 'workload',
      render: (_: any, r: any) => {
        if (!isAgentRole(r.role) && r.role !== 'ADMIN') return <Text type="secondary">—</Text>;
        const count = r.assignedTicketsCount || 0;
        const limit = r.workloadLimit || 10;
        const pct = Math.min(100, Math.round((count / limit) * 100));
        return (
          <div
            className="tabular-nums"
            style={{ cursor: onViewUserTickets ? 'pointer' : 'default' }}
            onClick={() => onViewUserTickets && onViewUserTickets(r.id)}
          >
            <Tag color={pct >= 80 ? 'red' : pct >= 50 ? 'orange' : 'green'} style={{ fontWeight: 600, margin: 0 }}>
              {count} / {limit} active
            </Tag>
          </div>
        );
      }
    },
    {
      title: 'Status',
      key: 'status',
      render: (_: any, r: any) => (
        <Tag color={r.isBlocked ? 'error' : 'success'} style={{ fontWeight: 600 }}>
          {r.isBlocked ? 'Suspended' : 'Active'}
        </Tag>
      )
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_: any, r: any) => (
        <Space direction="horizontal" size={8}>
          <Tooltip title="Edit account">
            <Button size="small" icon={<EditOutlined />} onClick={() => handleOpenEdit(r)} />
          </Tooltip>
          <Tooltip title={r.isBlocked ? 'Activate account' : 'Suspend account'}>
            <Button 
              size="small" 
              danger={!r.isBlocked}
              icon={r.isBlocked ? <UnlockOutlined /> : <LockOutlined />} 
              onClick={() => toggleBlockMutation.mutate({ id: r.id, isBlocked: !r.isBlocked })}
            />
          </Tooltip>
        </Space>
      )
    }
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Top summary stats */}
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={6}>
          <Card 
            size="small" 
            style={{ 
              borderRadius: 8, 
              background: darkMode ? '#131b2e' : '#fff',
              border: `1px solid ${darkMode ? '#1e293b' : '#e2e8f0'}`
            }}
          >
            <Statistic 
              title={<span style={{ color: darkMode ? '#94a3b8' : '#64748b', fontSize: 12 }}>REGISTERED USERS</span>}
              value={safeUsers.length}
              prefix={<TeamOutlined style={{ color: '#2563eb' }} />}
              valueStyle={{ color: darkMode ? '#fff' : '#0f172a', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={6}>
          <Card 
            size="small" 
            style={{ 
              borderRadius: 8, 
              background: darkMode ? '#131b2e' : '#fff',
              border: `1px solid ${darkMode ? '#1e293b' : '#e2e8f0'}`
            }}
          >
            <Statistic 
              title={<span style={{ color: darkMode ? '#94a3b8' : '#64748b', fontSize: 12 }}>ENGINEERS &amp; TECHNICIANS (L1–L3)</span>}
              value={safeUsers.filter(u => isAgentRole(u.role)).length}
              prefix={<UserOutlined style={{ color: '#059669' }} />}
              valueStyle={{ color: darkMode ? '#fff' : '#0f172a', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={6}>
          <Card 
            size="small" 
            style={{ 
              borderRadius: 8, 
              background: darkMode ? '#131b2e' : '#fff',
              border: `1px solid ${darkMode ? '#1e293b' : '#e2e8f0'}`
            }}
          >
            <Statistic 
              title={<span style={{ color: darkMode ? '#94a3b8' : '#64748b', fontSize: 12 }}>DEDICATED VIP AGENTS</span>}
              value={safeUsers.filter(u => u.isClientFidelity).length}
              prefix={<StarFilled style={{ color: '#eab308' }} />}
              valueStyle={{ color: '#eab308', fontWeight: 700 }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={6}>
          <Card 
            size="small" 
            style={{ 
              borderRadius: 8, 
              background: darkMode ? '#131b2e' : '#fff',
              border: `1px solid ${darkMode ? '#1e293b' : '#e2e8f0'}`
            }}
          >
            <Statistic 
              title={<span style={{ color: darkMode ? '#94a3b8' : '#64748b', fontSize: 12 }}>SYSTEM ADMINISTRATORS</span>}
              value={safeUsers.filter(u => u.role === 'ADMIN' || u.role === 'SUPER_ADMIN').length}
              prefix={<SafetyCertificateOutlined style={{ color: '#8b5cf6' }} />}
              valueStyle={{ color: darkMode ? '#fff' : '#0f172a', fontWeight: 700 }}
            />
          </Card>
        </Col>
      </Row>

      {/* Main Table Card */}
      <Card
        title={
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <Space direction="horizontal" size={8}>
              <UserOutlined style={{ color: '#3b82f6', fontSize: 18 }} />
              <span style={{ fontWeight: 700, fontSize: 16 }}>
                {filterRole === 'AGENT' ? 'Support Engineers, Tier Levels & Workload Limits' : 'Global Identity & Role Directory'}
              </span>
            </Space>

            <Space direction="horizontal" size={12} wrap>
              <Input.Search 
                placeholder="Search name, email, department..." 
                value={search} 
                onChange={(e) => setSearch(e.target.value)}
                style={{ width: 260 }}
                allowClear
              />
              <Select 
                value={selectedRole} 
                onChange={setSelectedRole} 
                style={{ width: 180 }}
              >
                <Select.Option value="ALL">All Roles</Select.Option>
                <Select.Option value="AGENT">All Support Agents</Select.Option>
                <Select.Option value="AGENT_L1">Agent L1</Select.Option>
                <Select.Option value="AGENT_L2">Agent L2</Select.Option>
                <Select.Option value="AGENT_L3">Agent L3</Select.Option>
                <Select.Option value="DEPT_MANAGER">Dept Manager</Select.Option>
                <Select.Option value="FIELD_TECH">Field Tech</Select.Option>
                <Select.Option value="FINANCE">Finance</Select.Option>
                <Select.Option value="AUDITOR">Auditor</Select.Option>
                <Select.Option value="TELEPHONY_OPERATOR">Telephony Operator</Select.Option>
                <Select.Option value="ADMIN">Admins</Select.Option>
                <Select.Option value="USER">Client Users</Select.Option>
              </Select>
              <Button 
                type="primary" 
                icon={<PlusOutlined />} 
                onClick={() => handleOpenEdit()}
                style={{ background: '#2563eb' }}
              >
                New User
              </Button>
            </Space>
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
          dataSource={Array.isArray(filteredUsers) ? filteredUsers : []} 
          rowKey="id" 
          loading={isLoading} 
          pagination={{ pageSize: 8 }}
        />
      </Card>

      {/* Agent Level Promotion Modal */}
      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CrownOutlined style={{ color: '#7c3aed' }} />
            <span>Agent Tier &amp; Capacity — {levelModalUser?.fullName}</span>
          </div>
        }
        open={!!levelModalUser}
        onCancel={() => setLevelModalUser(null)}
        footer={null}
        destroyOnHidden
      >
        <div style={{ marginBottom: 16, color: darkMode ? '#94a3b8' : '#64748b', fontSize: 13 }}>
          Configure support escalation tier and concurrent ticket capacity for this engineer.
        </div>
        <Form
          form={levelForm}
          layout="vertical"
          onFinish={(values) => {
            if (levelModalUser) {
              updateAgentLevelMutation.mutate({
                id: levelModalUser.id,
                level: values.level,
                workloadLimit: values.workloadLimit,
              });
            }
          }}
        >
          <Form.Item 
            name="level" 
            label="Support Tier Level" 
            rules={[{ required: true, message: 'Select an engineer tier' }]}
          >
            <Select size="large">
              <Select.Option value={1}>
                <div>
                  <strong>Level 1 (AGENT_L1) — Junior Triage & Claim</strong>
                  <div style={{ fontSize: 12, color: '#64748b' }}>
                    Claims unassigned tickets in their department and releases them back if escalation is needed.
                  </div>
                </div>
              </Select.Option>
              <Select.Option value={2}>
                <div>
                  <strong>Level 2 (AGENT_L2) — Senior Specialist</strong>
                  <div style={{ fontSize: 12, color: '#64748b' }}>
                    Full department visibility, escalation to Level 3, and technical diagnostics.
                  </div>
                </div>
              </Select.Option>
              <Select.Option value={3}>
                <div>
                  <strong>Level 3 (AGENT_L3) — Principal Architect & Escalation Lead</strong>
                  <div style={{ fontSize: 12, color: '#64748b' }}>
                    P1 outages, department reassignment oversight, and root-cause governance.
                  </div>
                </div>
              </Select.Option>
            </Select>
          </Form.Item>

          <Form.Item
            name="workloadLimit"
            label="Concurrent Ticket Workload Limit"
            rules={[{ required: true, message: 'Set max concurrent tickets (1-50)' }]}
          >
            <InputNumber min={1} max={50} style={{ width: '100%' }} size="large" addonAfter="active tickets max" />
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 24 }}>
            <Button onClick={() => setLevelModalUser(null)}>Cancel</Button>
            <Button 
              type="primary" 
              htmlType="submit" 
              loading={updateAgentLevelMutation.isPending}
              style={{ background: '#8b5cf6' }}
            >
              Save Tier & Capacity
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Client Fidelity Modal */}
      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <StarFilled style={{ color: '#eab308' }} />
            <span>Client Fidelity Agent (Dedicated VIP) — {fidelityModalUser?.fullName}</span>
          </div>
        }
        open={!!fidelityModalUser}
        onCancel={() => setFidelityModalUser(null)}
        footer={null}
        destroyOnHidden
      >
        <div style={{ marginBottom: 16, color: darkMode ? '#94a3b8' : '#64748b', fontSize: 13 }}>
          Grant <strong>Client Fidelity VIP</strong> status so new tickets created by the selected organization are automatically routed to this engineer with priority handling.
        </div>
        <Form
          form={fidelityForm}
          layout="vertical"
          onFinish={(values) => {
            if (fidelityModalUser) {
              updateClientFidelityMutation.mutate({
                id: fidelityModalUser.id,
                isClientFidelity: values.isClientFidelity,
                organizationId: values.organizationId,
                csatScore: values.csatScore
              });
            }
          }}
        >
          <Form.Item 
            name="isClientFidelity" 
            label="Dedicated VIP Agent Status" 
            valuePropName="checked"
          >
            <Switch checkedChildren="Active VIP" unCheckedChildren="Inactive" />
          </Form.Item>

          <Form.Item 
            name="organizationId" 
            label="Dedicated Client Organization" 
            rules={[{ required: true, message: 'Select a client organization' }]}
          >
            <Select placeholder="Select organization" allowClear>
              {safeOrganizations.map((org: any) => (
                <Select.Option key={org.id} value={org.id}>
                  {org.name} ({org.industry || 'Enterprise'})
                </Select.Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item 
            name="csatScore" 
            label="Customer Satisfaction Score (CSAT %)" 
            rules={[{ required: true }]}
          >
            <InputNumber min={50} max={100} addonAfter="%" style={{ width: '100%' }} />
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 24 }}>
            <Button onClick={() => setFidelityModalUser(null)}>Cancel</Button>
            <Button 
              type="primary" 
              htmlType="submit" 
              loading={updateClientFidelityMutation.isPending}
              style={{ background: '#eab308', borderColor: '#eab308', color: '#0f172a', fontWeight: 600 }}
            >
              Apply VIP Status
            </Button>
          </div>
        </Form>
      </Modal>

      {/* User Create/Edit Modal */}
      <Modal
        title={editingUser ? `Edit Account: ${editingUser.fullName || editingUser.email}` : 'Create User Account'}
        open={modalVisible}
        onCancel={() => {
          setModalVisible(false);
          setEditingUser(null);
        }}
        footer={null}
        destroyOnHidden
      >
        <Form 
          form={form} 
          layout="vertical" 
          onFinish={(val) => saveMutation.mutate(val)}
        >
          <Form.Item name="email" label="Email Address" rules={[{ required: true, type: 'email' }]}>
            <Input placeholder="agent@itbox.local" />
          </Form.Item>

          <Form.Item name="fullName" label="Full Name" rules={[{ required: true }]}>
            <Input placeholder="e.g. Samir Bensaid" />
          </Form.Item>

          {!editingUser && (
            <Form.Item name="password" label="Initial Password" rules={[{ required: true, min: 6 }]}>
              <Input.Password placeholder="Temporary password" />
            </Form.Item>
          )}

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="role" label="RBAC Role" rules={[{ required: true }]}>
                <Select>
                  <Select.Option value="CLIENT_USER">Client User</Select.Option>
                  <Select.Option value="CLIENT_ADMIN">Client Admin</Select.Option>
                  <Select.Option value="AGENT_L1">Agent L1 (Junior)</Select.Option>
                  <Select.Option value="AGENT_L2">Agent L2 (Senior)</Select.Option>
                  <Select.Option value="AGENT_L3">Agent L3 (Principal)</Select.Option>
                  <Select.Option value="DEPT_MANAGER">Department Manager</Select.Option>
                  <Select.Option value="FIELD_TECH">Field Technician</Select.Option>
                  <Select.Option value="TELEPHONY_OPERATOR">Telephony Operator</Select.Option>
                  <Select.Option value="FINANCE">Finance Officer</Select.Option>
                  <Select.Option value="AUDITOR">Compliance Auditor</Select.Option>
                  <Select.Option value="ADMIN">System Admin</Select.Option>
                  <Select.Option value="SUPER_ADMIN">Super Admin</Select.Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="workloadLimit" label="Workload Limit">
                <InputNumber min={1} max={50} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="defaultDeptId" label="Department">
                <Select allowClear placeholder="Select Department">
                  {safeDepartments.map((d: any) => (
                    <Select.Option key={d.id} value={d.id}>{d.name}</Select.Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="organizationId" label="Organization (Client Scope)">
                <Select allowClear placeholder="Select Organization">
                  {safeOrganizations.map((o: any) => (
                    <Select.Option key={o.id} value={o.id}>{o.name}</Select.Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="phone" label="Phone">
            <Input placeholder="+213 555 12 34 56" />
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 16 }}>
            <Button onClick={() => setModalVisible(false)}>Cancel</Button>
            <Button type="primary" htmlType="submit" loading={saveMutation.isPending} style={{ background: '#2563eb' }}>
              Save Account
            </Button>
          </div>
        </Form>
      </Modal>
    </div>
  );
};

export default UsersDirectory;
