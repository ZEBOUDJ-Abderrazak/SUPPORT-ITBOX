import { useState } from 'react';
import {
  Table, Card, Button, Tag, Space, Modal, Form, Input, Select, DatePicker,
  Typography, Row, Col, Statistic, Tooltip, notification, Badge, Divider
} from 'antd';
import {
  ToolOutlined, PlusOutlined, ClockCircleOutlined, CheckCircleOutlined,
  EnvironmentOutlined, UserOutlined, CarOutlined, PhoneOutlined,
  CalendarOutlined, SearchOutlined, AuditOutlined
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { WorkOrder, CustomerOrganization, User } from '../types';

const { Title, Text, Paragraph } = Typography;

interface FieldServiceProps {
  darkMode?: boolean;
}

export default function FieldServiceDispatch({ darkMode }: FieldServiceProps) {
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<WorkOrder | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [form] = Form.useForm();
  const [updateForm] = Form.useForm();
  const queryClient = useQueryClient();

  const { data: workOrders = [], isLoading } = useQuery<WorkOrder[]>({
    queryKey: ['workOrders'],
    queryFn: async () => (await api.get('/field-service')).data,
  });

  const { data: organizations = [] } = useQuery<CustomerOrganization[]>({
    queryKey: ['customers'],
    queryFn: async () => (await api.get('/customers')).data,
  });

  const { data: users = [] } = useQuery<User[]>({
    queryKey: ['field-service-users'],
    queryFn: async () => {
      try {
        const res = await api.get('/users');
        return Array.isArray(res.data) ? res.data : [];
      } catch {
        return [];
      }
    },
  });

  const technicians = users.filter(u => ['FIELD_TECH', 'AGENT', 'NETWORK_ENG', 'ADMIN', 'SUPER_ADMIN'].includes(u.role));

  const createMutation = useMutation({
    mutationFn: (values: any) => api.post('/field-service', values),
    onSuccess: () => {
      notification.success({ message: 'Success', description: 'Work Order scheduled successfully!' });
      setCreateModalOpen(false);
      form.resetFields();
      queryClient.invalidateQueries({ queryKey: ['workOrders'] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => api.put(`/field-service/${id}`, data),
    onSuccess: () => {
      notification.success({ message: 'Success', description: 'Work Order updated successfully!' });
      setSelectedOrder(null);
      queryClient.invalidateQueries({ queryKey: ['workOrders'] });
    },
  });

  const filteredOrders = workOrders.filter(wo => {
    if (filterStatus !== 'ALL' && wo.status !== filterStatus) return false;
    return true;
  });

  const statusConfig: Record<string, { color: string; label: string; icon: JSX.Element }> = {
    SCHEDULED: { color: 'blue', label: 'Scheduled', icon: <CalendarOutlined /> },
    EN_ROUTE: { color: 'orange', label: 'En Route', icon: <CarOutlined /> },
    ON_SITE: { color: 'purple', label: 'On Site', icon: <ToolOutlined /> },
    COMPLETED: { color: 'success', label: 'Completed', icon: <CheckCircleOutlined /> },
    CANCELLED: { color: 'default', label: 'Cancelled', icon: <ClockCircleOutlined /> },
  };

  const columns = [
    {
      title: 'Work Order',
      key: 'orderNumber',
      render: (_: any, record: WorkOrder) => (
        <div>
          <span style={{ fontWeight: 700, fontFamily: 'monospace', color: '#2563eb' }}>
            {record.orderNumber}
          </span>
          {record.ticketKey && (
            <Tag color="cyan" style={{ marginLeft: 6, fontSize: 11 }}>{record.ticketKey}</Tag>
          )}
          <div style={{ fontWeight: 600, fontSize: 13, marginTop: 4 }}>
            {record.purpose}
          </div>
        </div>
      ),
    },
    {
      title: 'Customer Site',
      key: 'site',
      render: (_: any, record: WorkOrder) => (
        <div>
          <div style={{ fontWeight: 600, fontSize: 13 }}>{record.organizationName}</div>
          <div style={{ fontSize: 12, color: '#64748b' }}>
            <EnvironmentOutlined style={{ marginRight: 4 }} />
            {record.siteAddress}
          </div>
        </div>
      ),
    },
    {
      title: 'Assigned Technician',
      key: 'tech',
      render: (_: any, record: WorkOrder) => (
        <span style={{ fontWeight: 500 }}>
          <UserOutlined style={{ marginRight: 6, color: '#2563eb' }} />
          {record.technicianName || 'Unassigned'}
        </span>
      ),
    },
    {
      title: 'Schedule',
      key: 'schedule',
      render: (_: any, record: WorkOrder) => (
        <div>
          <div style={{ fontWeight: 600, fontSize: 13 }}>{record.scheduledDate}</div>
          <span style={{ fontSize: 12, color: '#64748b' }}>
            <ClockCircleOutlined style={{ marginRight: 4 }} />
            {record.timeWindow}
          </span>
        </div>
      ),
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      render: (st: string) => {
        const conf = statusConfig[st] || { color: 'default', label: st };
        return <Tag color={conf.color} style={{ fontWeight: 600 }}>{conf.label}</Tag>;
      },
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_: any, record: WorkOrder) => (
        <Space size="small">
          <Button size="small" type="primary" ghost onClick={() => {
            setSelectedOrder(record);
            updateForm.setFieldsValue({
              status: record.status,
              workPerformed: record.workPerformed,
              partsUsed: record.partsUsed,
              billableHours: record.billableHours,
            });
          }}>
            Update
          </Button>
          <Tooltip title={`Call Contact: ${record.contactPhone}`}>
            <a href={`tel:${record.contactPhone.replace(/\s+/g, '')}`}>
              <Button size="small" icon={<PhoneOutlined />} />
            </a>
          </Tooltip>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <Title level={4} style={{ margin: 0, color: darkMode ? '#f8fafc' : '#0f172a' }}>
            <ToolOutlined style={{ marginRight: 8, color: '#2563eb' }} />
            Field Service & Technician Dispatch
          </Title>
          <Text type="secondary" style={{ fontSize: 13 }}>
            Schedule and manage on-site technician dispatches, hardware interventions, and work orders.
          </Text>
        </div>
        <Space>
          <Select value={filterStatus} onChange={setFilterStatus} style={{ width: 160 }}>
            <Select.Option value="ALL">All Statuses</Select.Option>
            <Select.Option value="SCHEDULED">Scheduled</Select.Option>
            <Select.Option value="EN_ROUTE">En Route</Select.Option>
            <Select.Option value="ON_SITE">On Site</Select.Option>
            <Select.Option value="COMPLETED">Completed</Select.Option>
          </Select>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setCreateModalOpen(true)}
            style={{ background: '#2563eb', borderColor: '#2563eb', borderRadius: 8 }}
          >
            Dispatch Technician
          </Button>
        </Space>
      </div>

      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 12, background: darkMode ? '#1e293b' : '#fff' }}>
            <Statistic title="Total Work Orders" value={workOrders.length} prefix={<ToolOutlined />} valueStyle={{ color: '#2563eb' }} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 12, background: darkMode ? '#1e293b' : '#fff' }}>
            <Statistic title="Scheduled / In Progress" value={workOrders.filter(w => ['SCHEDULED', 'EN_ROUTE', 'ON_SITE'].includes(w.status)).length} prefix={<CarOutlined />} valueStyle={{ color: '#f59e0b' }} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 12, background: darkMode ? '#1e293b' : '#fff' }}>
            <Statistic title="Completed Visits" value={workOrders.filter(w => w.status === 'COMPLETED').length} prefix={<CheckCircleOutlined />} valueStyle={{ color: '#10b981' }} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 12, background: darkMode ? '#1e293b' : '#fff' }}>
            <Statistic title="Active Technicians" value={technicians.length} prefix={<UserOutlined />} valueStyle={{ color: '#8b5cf6' }} />
          </Card>
        </Col>
      </Row>

      <Table
        dataSource={Array.isArray(filteredOrders) ? filteredOrders : []}
        columns={columns}
        rowKey="id"
        loading={isLoading}
        pagination={{ pageSize: 8 }}
        style={{ borderRadius: 12, overflow: 'hidden' }}
      />

      {/* Dispatch Modal */}
      <Modal
        title={<div style={{ fontWeight: 700, fontSize: 18 }}>Create Technician Work Order</div>}
        open={createModalOpen}
        onCancel={() => setCreateModalOpen(false)}
        footer={null}
        width={680}
      >
        <Form form={form} layout="vertical" onFinish={createMutation.mutate} style={{ marginTop: 12 }}>
          <Form.Item name="purpose" label="Intervention Purpose / Problem Statement" rules={[{ required: true }]}>
            <Input placeholder="e.g. Splicing damaged fiber link and replacing redundant power supply" />
          </Form.Item>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="organizationId" label="Customer Organization" rules={[{ required: true }]}>
                <Select placeholder="Select client company" onChange={(orgId) => {
                  const org = organizations.find(o => o.id === orgId);
                  if (org) {
                    form.setFieldsValue({
                      siteAddress: `${org.address}, ${org.city}`,
                      contactName: org.primaryContact,
                      contactPhone: org.phone,
                    });
                  }
                }}>
                  {organizations.map(o => (
                    <Select.Option key={o.id} value={o.id}>{o.name}</Select.Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="technicianId" label="Assign Technician" rules={[{ required: true }]}>
                <Select placeholder="Select available technician" onChange={(techId) => {
                  const tech = technicians.find(t => String(t.id) === String(techId));
                  if (tech) {
                    form.setFieldsValue({ technicianName: tech.fullName || tech.email });
                  }
                }}>
                  {technicians.map(t => (
                    <Select.Option key={t.id} value={t.id}>{t.fullName || t.email} ({t.role})</Select.Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="technicianName" hidden><Input /></Form.Item>

          <Row gutter={16}>
            <Col span={14}>
              <Form.Item name="siteAddress" label="Customer Site Address" rules={[{ required: true }]}>
                <Input placeholder="Physical address for technician GPS" />
              </Form.Item>
            </Col>
            <Col span={10}>
              <Form.Item name="contactPhone" label="Site Phone Number" rules={[{ required: true }]}>
                <Input placeholder="+213 550 00 00 00" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="scheduledDate" label="Scheduled Date" initialValue={new Date().toISOString().slice(0, 10)} rules={[{ required: true }]}>
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="timeWindow" label="Arrival Window" initialValue="09:00 - 12:00">
                <Select>
                  <Select.Option value="09:00 - 12:00">Morning (09:00 - 12:00)</Select.Option>
                  <Select.Option value="13:00 - 16:00">Afternoon (13:00 - 16:00)</Select.Option>
                  <Select.Option value="16:00 - 19:00">Late Afternoon (16:00 - 19:00)</Select.Option>
                  <Select.Option value="EMERGENCY_2H">Emergency 2-Hour Window</Select.Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="partsUsed" label="Equipment / Spare Parts Required">
            <Input placeholder="e.g. 1x SFP+ 10G Transceiver, 1x Cat6A Cable Roll" />
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <Button onClick={() => setCreateModalOpen(false)}>Cancel</Button>
            <Button type="primary" htmlType="submit" loading={createMutation.isPending} style={{ background: '#2563eb' }}>
              Confirm &amp; Dispatch
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Update Work Order Modal */}
      <Modal
        title={<div style={{ fontWeight: 700 }}>Update Work Order — {selectedOrder?.orderNumber}</div>}
        open={!!selectedOrder}
        onCancel={() => setSelectedOrder(null)}
        footer={null}
      >
        {selectedOrder && (
          <Form form={updateForm} layout="vertical" onFinish={(values) => updateMutation.mutate({ id: selectedOrder.id, data: values })}>
            <Form.Item name="status" label="Work Order Status">
              <Select>
                <Select.Option value="SCHEDULED">Scheduled</Select.Option>
                <Select.Option value="EN_ROUTE">En Route to Site</Select.Option>
                <Select.Option value="ON_SITE">On Site Working</Select.Option>
                <Select.Option value="COMPLETED">Completed</Select.Option>
                <Select.Option value="CANCELLED">Cancelled</Select.Option>
              </Select>
            </Form.Item>

            <Form.Item name="workPerformed" label="Technician Work Summary & Findings">
              <Input.TextArea placeholder="Details of troubleshooting, diagnostics, hardware replaced..." rows={3} />
            </Form.Item>

            <Form.Item name="partsUsed" label="Parts & Components Replaced">
              <Input placeholder="e.g. 1x Cisco Power Supply Model PWR-C1-350WAC" />
            </Form.Item>

            <Form.Item name="billableHours" label="Billable On-Site Hours">
              <Input type="number" step="0.5" />
            </Form.Item>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <Button onClick={() => setSelectedOrder(null)}>Cancel</Button>
              <Button type="primary" htmlType="submit" loading={updateMutation.isPending} style={{ background: '#2563eb' }}>
                Save Updates
              </Button>
            </div>
          </Form>
        )}
      </Modal>
    </div>
  );
}
