import { useState } from 'react';
import {
  Table, Card, Button, Tag, Space, Switch, Modal, Form, Input, Select,
  Typography, Row, Col, Statistic, notification
} from 'antd';
import {
  ThunderboltOutlined, CheckCircleOutlined, PlusOutlined,
  BranchesOutlined, BellOutlined, SafetyCertificateOutlined
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { AutomationRule } from '../types';

const { Title, Text, Paragraph } = Typography;

interface AutomationProps {
  darkMode?: boolean;
}

export default function AutomationEngine({ darkMode }: AutomationProps) {
  const queryClient = useQueryClient();

  const { data: rules = [], isLoading } = useQuery<AutomationRule[]>({
    queryKey: ['automationRules'],
    queryFn: async () => (await api.get('/automation')).data,
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      api.put(`/automation/${id}`, { isActive }),
    onSuccess: () => {
      notification.success({ message: 'Rule Updated', description: 'Automation rule status updated' });
      queryClient.invalidateQueries({ queryKey: ['automationRules'] });
    },
  });

  const columns = [
    {
      title: 'Automation Rule Name',
      key: 'name',
      render: (_: any, record: AutomationRule) => (
        <div>
          <div style={{ fontWeight: 700, fontSize: 14, color: darkMode ? '#f8fafc' : '#0f172a' }}>
            {record.name}
          </div>
          <span style={{ fontSize: 11, fontFamily: 'monospace', color: '#2563eb', background: darkMode ? 'rgba(37,99,235,0.2)' : '#eff6ff', padding: '1px 6px', borderRadius: 4 }}>
            TRIGGER: {record.trigger}
          </span>
        </div>
      ),
    },
    {
      title: 'Trigger Conditions',
      dataIndex: 'conditionSummary',
      key: 'condition',
      render: (cond: string) => (
        <code style={{ fontSize: 12, padding: '3px 8px', borderRadius: 6, background: darkMode ? '#1e293b' : '#f1f5f9' }}>
          {cond}
        </code>
      ),
    },
    {
      title: 'Executed Actions',
      dataIndex: 'actionSummary',
      key: 'action',
      render: (act: string) => (
        <span style={{ fontSize: 12, color: '#475569' }}>
          <BranchesOutlined style={{ marginRight: 4, color: '#10b981' }} />
          {act}
        </span>
      ),
    },
    {
      title: 'Total Executions',
      dataIndex: 'executionCount',
      key: 'executionCount',
      render: (count: number) => (
        <Tag color="blue" style={{ fontWeight: 600 }}>{count} runs</Tag>
      ),
    },
    {
      title: 'Active State',
      key: 'isActive',
      render: (_: any, record: AutomationRule) => (
        <Switch
          checked={record.isActive}
          onChange={(checked) => toggleMutation.mutate({ id: record.id, isActive: checked })}
        />
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <Title level={4} style={{ margin: 0, color: darkMode ? '#f8fafc' : '#0f172a' }}>
            <ThunderboltOutlined style={{ marginRight: 8, color: '#2563eb' }} />
            SLA & Automation Rules Engine
          </Title>
          <Text type="secondary" style={{ fontSize: 13 }}>
            Configure automatic escalations, routing matrices, and trigger-based notifications to prevent SLA breaches.
          </Text>
        </div>
      </div>

      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 12, background: darkMode ? '#1e293b' : '#fff' }}>
            <Statistic title="Configured Rules" value={rules.length} prefix={<ThunderboltOutlined />} valueStyle={{ color: '#2563eb' }} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 12, background: darkMode ? '#1e293b' : '#fff' }}>
            <Statistic title="Active Automation" value={rules.filter(r => r.isActive).length} prefix={<CheckCircleOutlined />} valueStyle={{ color: '#10b981' }} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 12, background: darkMode ? '#1e293b' : '#fff' }}>
            <Statistic title="Total Executions" value={rules.reduce((sum, r) => sum + (r.executionCount || 0), 0)} prefix={<BranchesOutlined />} valueStyle={{ color: '#8b5cf6' }} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 12, background: darkMode ? '#1e293b' : '#fff' }}>
            <Statistic
              title="Active Rule Coverage"
              value={rules.length > 0 ? Math.round((rules.filter(r => r.isActive).length / rules.length) * 100) : 0}
              suffix="%"
              valueStyle={{ color: '#16a34a' }}
            />
          </Card>
        </Col>
      </Row>

      <Table
        dataSource={Array.isArray(rules) ? rules : []}
        columns={columns}
        rowKey="id"
        loading={isLoading}
        pagination={false}
        style={{ borderRadius: 12, overflow: 'hidden' }}
      />
    </div>
  );
}
