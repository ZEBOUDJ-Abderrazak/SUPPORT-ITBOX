import React, { useState } from 'react';
import { 
  Table, Tag, Button, Space, Card, Modal, Form, Input, Select, 
  message, Typography, Row, Col, Tabs, Badge
} from 'antd';
import { 
  ApartmentOutlined, TagsOutlined, PlusOutlined, EditOutlined, 
  DeleteOutlined, SafetyCertificateOutlined, CheckCircleOutlined 
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { Department, TicketCategory } from '../types';

const { Title, Text } = Typography;

interface DeptCatProps {
  darkMode?: boolean;
}

export const DepartmentsCategories: React.FC<DeptCatProps> = ({ darkMode = false }) => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('categories');
  const [catModalVisible, setCatModalVisible] = useState(false);
  const [deptModalVisible, setDeptModalVisible] = useState(false);
  const [editingCategory, setEditingCategory] = useState<TicketCategory | null>(null);
  const [editingDept, setEditingDept] = useState<Department | null>(null);

  const [catForm] = Form.useForm();
  const [deptForm] = Form.useForm();

  const { data: categories = [], isLoading: catLoading } = useQuery<TicketCategory[]>({
    queryKey: ['categories'],
    queryFn: async () => {
      const res = await api.get('/categories');
      return Array.isArray(res.data) ? res.data : [];
    }
  });

  const { data: departments = [], isLoading: deptLoading } = useQuery<Department[]>({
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

  const safeCategories = Array.isArray(categories) ? categories : [];
  const safeDepartments = Array.isArray(departments) ? departments : [];
  const safeSupportGroups = Array.isArray(supportGroups) ? supportGroups : [];

  // Category mutations
  const saveCatMutation = useMutation({
    mutationFn: async (values: any) => {
      if (editingCategory) {
        return api.put(`/categories/${editingCategory.id}`, values);
      }
      return api.post('/categories', values);
    },
    onSuccess: () => {
      message.success(editingCategory ? 'Category updated' : 'Category created');
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      setCatModalVisible(false);
      setEditingCategory(null);
      catForm.resetFields();
    }
  });

  const deleteCatMutation = useMutation({
    mutationFn: async (id: string) => {
      return api.delete(`/categories/${id}`);
    },
    onSuccess: () => {
      message.success('Category removed');
      queryClient.invalidateQueries({ queryKey: ['categories'] });
    }
  });

  // Dept mutations
  const saveDeptMutation = useMutation({
    mutationFn: async (values: any) => {
      if (editingDept) {
        return api.put(`/admin/departments/${editingDept.id}`, values);
      }
      return api.post('/admin/departments', values);
    },
    onSuccess: () => {
      message.success(editingDept ? 'Department updated' : 'Department created');
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      queryClient.invalidateQueries({ queryKey: ['departments-list'] });
      setDeptModalVisible(false);
      setEditingDept(null);
      deptForm.resetFields();
    }
  });

  const deleteDeptMutation = useMutation({
    mutationFn: async (id: string | number) => {
      return api.delete(`/admin/departments/${id}`);
    },
    onSuccess: () => {
      message.success('Department removed');
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      queryClient.invalidateQueries({ queryKey: ['departments-list'] });
    }
  });

  const handleOpenCatEdit = (cat?: TicketCategory) => {
    if (cat) {
      setEditingCategory(cat);
      catForm.setFieldsValue(cat);
    } else {
      setEditingCategory(null);
      catForm.resetFields();
      catForm.setFieldsValue({
        domain: 'IT',
        slaRecoveryHours: 4,
        active: true
      });
    }
    setCatModalVisible(true);
  };

  const handleOpenDeptEdit = (dept?: Department) => {
    if (dept) {
      setEditingDept(dept);
      deptForm.setFieldsValue({
        name: dept.name,
        type: dept.type,
        slaHours: dept.slaHours
      });
    } else {
      setEditingDept(null);
      deptForm.resetFields();
      deptForm.setFieldsValue({
        type: 'IT',
        slaHours: 8
      });
    }
    setDeptModalVisible(true);
  };

  const categoryColumns = [
    {
      title: 'Category & Code',
      key: 'name',
      render: (_: any, r: TicketCategory) => (
        <Space direction="vertical" size={2}>
          <Space direction="horizontal" size={8}>
            <span style={{ fontWeight: 600, fontSize: 14 }}>{r.name}</span>
            <Tag color="cyan" style={{ fontFamily: 'monospace', fontSize: 11 }}>{r.code}</Tag>
          </Space>
          <Text type="secondary" style={{ fontSize: 12 }}>{r.description}</Text>
        </Space>
      )
    },
    {
      title: 'Domain',
      dataIndex: 'domain',
      key: 'domain',
      render: (domain: string) => (
        <Tag color={domain === 'OT' ? 'gold' : domain === 'IT' ? 'blue' : 'purple'} style={{ fontWeight: 600 }}>
          {domain === 'OT' ? 'OT Industrial' : domain === 'IT' ? 'IT Enterprise' : 'Hybrid / Cyber'}
        </Tag>
      )
    },
    {
      title: 'Default Routing Group',
      dataIndex: 'defaultSupportGroupId',
      key: 'defaultSupportGroupId',
      render: (gid: string) => {
        const sg = safeSupportGroups.find(g => g.id === gid);
        return (
          <Tag color="geekblue">
            {sg ? sg.name : (gid || 'Unassigned')}
          </Tag>
        );
      }
    },
    {
      title: 'SLA Recovery Target',
      dataIndex: 'slaRecoveryHours',
      key: 'slaRecoveryHours',
      render: (hrs: number) => <span>{hrs} hours</span>
    },
    {
      title: 'Status',
      dataIndex: 'active',
      key: 'active',
      render: (active: boolean) => (
        <Badge status={active ? 'success' : 'default'} text={active ? 'Active' : 'Inactive'} />
      )
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_: any, r: TicketCategory) => (
        <Space direction="horizontal" size={8}>
          <Button size="small" icon={<EditOutlined />} onClick={() => handleOpenCatEdit(r)} />
          <Button size="small" danger icon={<DeleteOutlined />} onClick={() => {
            Modal.confirm({
              title: `Delete category ${r.name}?`,
              okText: 'Delete',
              okType: 'danger',
              onOk: () => deleteCatMutation.mutate(r.id)
            });
          }} />
        </Space>
      )
    }
  ];

  const deptColumns = [
    {
      title: 'Department Name',
      dataIndex: 'name',
      key: 'name',
      render: (text: string) => <strong style={{ fontSize: 14 }}>{text}</strong>
    },
    {
      title: 'Domain Type',
      dataIndex: 'type',
      key: 'type',
      render: (type: string) => (
        <Tag color={type === 'OT' ? 'gold' : 'blue'} style={{ fontWeight: 600 }}>
          {type === 'OT' ? 'OT Operations' : 'IT Services'}
        </Tag>
      )
    },
    {
      title: 'Base SLA Window',
      dataIndex: 'slaHours',
      key: 'slaHours',
      render: (hrs: number) => <span>{hrs || 4} hours</span>
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_: any, r: Department) => (
        <Space direction="horizontal" size={8}>
          <Button size="small" icon={<EditOutlined />} onClick={() => handleOpenDeptEdit(r)} />
          <Button size="small" danger icon={<DeleteOutlined />} onClick={() => {
            Modal.confirm({
              title: `Delete department ${r.name}?`,
              okText: 'Delete',
              okType: 'danger',
              onOk: () => deleteDeptMutation.mutate(r.id)
            });
          }} />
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
              key: 'categories',
              label: (
                <Space direction="horizontal" size={6}>
                  <TagsOutlined />
                  <span>Service Catalog & Categories ({safeCategories.length})</span>
                </Space>
              ),
              children: (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
                    <Text type="secondary">
                      Define the ticket classifications, domain boundaries (IT/OT), and auto-assignment targets.
                    </Text>
                    <Button 
                      type="primary" 
                      icon={<PlusOutlined />} 
                      onClick={() => handleOpenCatEdit()}
                      style={{ background: '#2563eb' }}
                    >
                      New Category
                    </Button>
                  </div>
                  <Table 
                    columns={categoryColumns} 
                    dataSource={safeCategories} 
                    rowKey="id" 
                    loading={catLoading} 
                    pagination={{ pageSize: 8 }}
                  />
                </div>
              )
            },
            {
              key: 'departments',
              label: (
                <Space direction="horizontal" size={6}>
                  <ApartmentOutlined />
                  <span>Organizational Departments ({safeDepartments.length})</span>
                </Space>
              ),
              children: (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
                    <Text type="secondary">
                      Manage business unit hierarchies, engineering teams, and standard resolution policies.
                    </Text>
                    <Button 
                      type="primary" 
                      icon={<PlusOutlined />} 
                      onClick={() => handleOpenDeptEdit()}
                      style={{ background: '#2563eb' }}
                    >
                      New Department
                    </Button>
                  </div>
                  <Table 
                    columns={deptColumns} 
                    dataSource={safeDepartments} 
                    rowKey="id" 
                    loading={deptLoading} 
                    pagination={{ pageSize: 8 }}
                  />
                </div>
              )
            }
          ]}
        />
      </Card>

      {/* Category Modal */}
      <Modal
        title={editingCategory ? `Edit Category: ${editingCategory.name}` : 'Create Ticket Category'}
        open={catModalVisible}
        onCancel={() => {
          setCatModalVisible(false);
          setEditingCategory(null);
        }}
        footer={null}
        destroyOnHidden
      >
        <Form 
          form={catForm} 
          layout="vertical" 
          onFinish={(val) => saveCatMutation.mutate(val)}
          style={{ marginTop: 16 }}
        >
          <Row gutter={16}>
            <Col span={16}>
              <Form.Item name="name" label="Category Name" rules={[{ required: true }]}>
                <Input placeholder="e.g. Identity & Access Management (IAM)" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="code" label="Code" rules={[{ required: true }]}>
                <Input placeholder="e.g. CAT-IAM" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="domain" label="Domain Classification" rules={[{ required: true }]}>
                <Select>
                  <Select.Option value="IT">IT Enterprise</Select.Option>
                  <Select.Option value="OT">OT Industrial</Select.Option>
                  <Select.Option value="HYBRID">Hybrid Security</Select.Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="slaRecoveryHours" label="Target SLA (Hours)" rules={[{ required: true }]}>
                <Input type="number" min={1} max={72} />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="defaultSupportGroupId" label="Default Support Routing Group">
            <Select allowClear placeholder="Select support group">
              {safeSupportGroups.map(sg => (
                <Select.Option key={sg.id} value={sg.id}>{sg.name} ({sg.code})</Select.Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item name="description" label="Description">
            <Input.TextArea rows={3} placeholder="Examples of issues that belong in this category..." />
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
            <Button onClick={() => setCatModalVisible(false)}>Cancel</Button>
            <Button type="primary" htmlType="submit" loading={saveCatMutation.isPending} style={{ background: '#2563eb' }}>
              Save Category
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Department Modal */}
      <Modal
        title={editingDept ? `Edit Department: ${editingDept.name}` : 'Create Department'}
        open={deptModalVisible}
        onCancel={() => {
          setDeptModalVisible(false);
          setEditingDept(null);
        }}
        footer={null}
        destroyOnHidden
      >
        <Form 
          form={deptForm} 
          layout="vertical" 
          onFinish={(val) => saveDeptMutation.mutate(val)}
          style={{ marginTop: 16 }}
        >
          <Form.Item name="name" label="Department Name" rules={[{ required: true }]}>
            <Input placeholder="e.g. SCADA Control Room Alpha" />
          </Form.Item>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="type" label="Domain Type" rules={[{ required: true }]}>
                <Select>
                  <Select.Option value="IT">IT Enterprise</Select.Option>
                  <Select.Option value="OT">OT Industrial</Select.Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="slaHours" label="Base SLA Window (Hours)" rules={[{ required: true }]}>
                <Input type="number" min={1} max={168} />
              </Form.Item>
            </Col>
          </Row>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
            <Button onClick={() => setDeptModalVisible(false)}>Cancel</Button>
            <Button type="primary" htmlType="submit" loading={saveDeptMutation.isPending} style={{ background: '#2563eb' }}>
              Save Department
            </Button>
          </div>
        </Form>
      </Modal>
    </div>
  );
};

export default DepartmentsCategories;
