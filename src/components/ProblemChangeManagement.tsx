import React, { useState } from 'react';
import { 
  Table, Tag, Button, Space, Card, Modal, Form, Input, Select, 
  message, Typography, Row, Col, Tabs, Badge, Tooltip, Alert, Descriptions 
} from 'antd';
import { 
  BugOutlined, RetweetOutlined, PlusOutlined, EditOutlined, 
  CheckCircleOutlined, ExclamationCircleOutlined, ClockCircleOutlined, 
  SafetyCertificateOutlined, EyeOutlined 
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { ProblemRecord, ChangeRequest } from '../types';

const { Title, Text, Paragraph } = Typography;

interface ProblemChangeProps {
  darkMode?: boolean;
}

export const ProblemChangeManagement: React.FC<ProblemChangeProps> = ({ darkMode = false }) => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'problems' | 'changes'>('problems');

  const [problemModal, setProblemModal] = useState(false);
  const [changeModal, setChangeModal] = useState(false);
  const [detailModal, setDetailModal] = useState<{ type: 'problem' | 'change'; data: any } | null>(null);

  const [problemForm] = Form.useForm();
  const [changeForm] = Form.useForm();

  // Queries
  const { data: problems = [], isLoading: probLoading } = useQuery<ProblemRecord[]>({
    queryKey: ['problems'],
    queryFn: async () => {
      const res = await api.get('/problems-changes/problems');
      return res.data;
    }
  });

  const { data: changes = [], isLoading: changeLoading } = useQuery<ChangeRequest[]>({
    queryKey: ['changes'],
    queryFn: async () => {
      const res = await api.get('/problems-changes/changes');
      return res.data;
    }
  });

  // Mutations
  const createProblemMutation = useMutation({
    mutationFn: async (val: any) => api.post('/problems-changes/problems', val),
    onSuccess: () => {
      message.success('Problem record created');
      queryClient.invalidateQueries({ queryKey: ['problems'] });
      setProblemModal(false);
      problemForm.resetFields();
    }
  });

  const createChangeMutation = useMutation({
    mutationFn: async (val: any) => api.post('/problems-changes/changes', val),
    onSuccess: () => {
      message.success('RFC Change request submitted');
      queryClient.invalidateQueries({ queryKey: ['changes'] });
      setChangeModal(false);
      changeForm.resetFields();
    }
  });

  const cabApproveMutation = useMutation({
    mutationFn: async ({ id, decision }: { id: string; decision: 'APPROVED' | 'REJECTED' }) => {
      return api.post(`/problems-changes/changes/${id}/cab-approve`, { decision });
    },
    onSuccess: (_, vars) => {
      message.success(`Change Request has been ${vars.decision}`);
      queryClient.invalidateQueries({ queryKey: ['changes'] });
      if (detailModal) {
        setDetailModal(null);
      }
    }
  });

  const problemColumns = [
    {
      title: 'Problem ID & Title',
      key: 'title',
      render: (_: any, r: ProblemRecord) => (
        <Space direction="vertical" size={2}>
          <Space direction="horizontal" size={8}>
            <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#ef4444' }}>{r.problemKey}</span>
            <span style={{ fontWeight: 600 }}>{r.title}</span>
          </Space>
          <Text type="secondary" style={{ fontSize: 12 }}>
            Root Cause: {r.rootCause || 'Under active diagnostic investigation...'}
          </Text>
        </Space>
      )
    },
    {
      title: 'Severity',
      dataIndex: 'severity',
      key: 'severity',
      render: (sev: string) => {
        const colors: Record<string, string> = {
          CRITICAL: 'red',
          MAJOR: 'orange',
          MINOR: 'blue'
        };
        return <Tag color={colors[sev] || 'default'}>{sev}</Tag>;
      }
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      render: (st: string) => {
        const colors: Record<string, string> = {
          KNOWN_ERROR: 'purple',
          RESOLVED: 'success',
          UNDER_INVESTIGATION: 'processing',
          CLOSED: 'default'
        };
        return <Badge status={colors[st] as any} text={st?.replace('_', ' ')} />;
      }
    },
    {
      title: 'Linked Incidents',
      dataIndex: 'linkedIncidentIds',
      key: 'linkedIncidentIds',
      render: (ids: string[]) => (
        <Tag color="cyan">{ids?.length || 0} Incidents</Tag>
      )
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_: any, r: ProblemRecord) => (
        <Button 
          size="small" 
          icon={<EyeOutlined />} 
          onClick={() => setDetailModal({ type: 'problem', data: r })}
        >
          View KEDB
        </Button>
      )
    }
  ];

  const changeColumns = [
    {
      title: 'RFC ID & Title',
      key: 'title',
      render: (_: any, r: ChangeRequest) => (
        <Space direction="vertical" size={2}>
          <Space direction="horizontal" size={8}>
            <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#3b82f6' }}>{r.rfcKey}</span>
            <span style={{ fontWeight: 600 }}>{r.title}</span>
          </Space>
          <Text type="secondary" style={{ fontSize: 12 }}>
            Scheduled: {r.scheduledStart ? new Date(r.scheduledStart).toLocaleString() : 'TBD'}
          </Text>
        </Space>
      )
    },
    {
      title: 'Change Type',
      dataIndex: 'changeType',
      key: 'changeType',
      render: (ct: string) => {
        const colors: Record<string, string> = {
          EMERGENCY: 'red',
          NORMAL: 'blue',
          STANDARD: 'green'
        };
        return <Tag color={colors[ct]}>{ct}</Tag>;
      }
    },
    {
      title: 'Risk Level',
      dataIndex: 'riskLevel',
      key: 'riskLevel',
      render: (rl: string) => {
        const colors: Record<string, string> = {
          CRITICAL: 'red',
          HIGH: 'orange',
          MEDIUM: 'gold',
          LOW: 'cyan'
        };
        return <Tag color={colors[rl]}>{rl}</Tag>;
      }
    },
    {
      title: 'CAB Approval Status',
      dataIndex: 'cabApprovalStatus',
      key: 'cabApprovalStatus',
      render: (st: string) => {
        const colors: Record<string, string> = {
          APPROVED: 'success',
          PENDING_CAB: 'warning',
          REJECTED: 'error',
          DRAFT: 'default'
        };
        return <Badge status={colors[st] as any} text={st?.replace('_', ' ')} />;
      }
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_: any, r: ChangeRequest) => (
        <Space direction="horizontal" size={8}>
          <Button 
            size="small" 
            icon={<EyeOutlined />} 
            onClick={() => setDetailModal({ type: 'change', data: r })}
          >
            Review RFC
          </Button>
          {r.cabApprovalStatus === 'PENDING_CAB' && (
            <Button 
              size="small" 
              type="primary" 
              style={{ background: '#10b981' }}
              onClick={() => cabApproveMutation.mutate({ id: r.id, decision: 'APPROVED' })}
            >
              Approve
            </Button>
          )}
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
          onChange={(k) => setActiveTab(k as any)}
          items={[
            {
              key: 'problems',
              label: (
                <Space direction="horizontal" size={6}>
                  <BugOutlined />
                  <span>Problem Records & KEDB ({problems.length})</span>
                </Space>
              ),
              children: (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
                    <Text type="secondary">
                      Identify underlying causes of recurring incidents, document workarounds, and update Known Error Database (KEDB).
                    </Text>
                    <Button 
                      type="primary" 
                      icon={<PlusOutlined />} 
                      onClick={() => {
                        problemForm.resetFields();
                        problemForm.setFieldsValue({ severity: 'MAJOR', status: 'UNDER_INVESTIGATION' });
                        setProblemModal(true);
                      }}
                      style={{ background: '#ef4444' }}
                    >
                      New Problem Record
                    </Button>
                  </div>
                  <Table 
                    columns={problemColumns} 
                    dataSource={Array.isArray(problems) ? problems : []} 
                    rowKey="id" 
                    loading={probLoading} 
                    pagination={{ pageSize: 8 }}
                  />
                </div>
              )
            },
            {
              key: 'changes',
              label: (
                <Space direction="horizontal" size={6}>
                  <RetweetOutlined />
                  <span>Change Management (RFC) ({changes.length})</span>
                </Space>
              ),
              children: (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
                    <Text type="secondary">
                      Request for Change (RFC) governance, risk assessment, Change Advisory Board (CAB) reviews, and rollback contingencies.
                    </Text>
                    <Button 
                      type="primary" 
                      icon={<PlusOutlined />} 
                      onClick={() => {
                        changeForm.resetFields();
                        changeForm.setFieldsValue({ changeType: 'NORMAL', riskLevel: 'MEDIUM', cabApprovalStatus: 'PENDING_CAB' });
                        setChangeModal(true);
                      }}
                      style={{ background: '#2563eb' }}
                    >
                      Submit RFC
                    </Button>
                  </div>
                  <Table 
                    columns={changeColumns} 
                    dataSource={Array.isArray(changes) ? changes : []} 
                    rowKey="id" 
                    loading={changeLoading} 
                    pagination={{ pageSize: 8 }}
                  />
                </div>
              )
            }
          ]}
        />
      </Card>

      {/* Problem Modal */}
      <Modal
        title="Open ITIL Problem Investigation"
        open={problemModal}
        onCancel={() => setProblemModal(false)}
        footer={null}
        destroyOnHidden
      >
        <Form 
          form={problemForm} 
          layout="vertical" 
          onFinish={(val) => createProblemMutation.mutate(val)}
        >
          <Form.Item name="title" label="Problem Title / Headline" rules={[{ required: true }]}>
            <Input placeholder="e.g. Memory leak causing intermittent SCADA Gateway reboots" />
          </Form.Item>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="severity" label="Severity" rules={[{ required: true }]}>
                <Select>
                  <Select.Option value="CRITICAL">Critical (Production Halt)</Select.Option>
                  <Select.Option value="MAJOR">Major (Service Degraded)</Select.Option>
                  <Select.Option value="MINOR">Minor (Localized)</Select.Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="status" label="Initial Status" rules={[{ required: true }]}>
                <Select>
                  <Select.Option value="UNDER_INVESTIGATION">Under Investigation</Select.Option>
                  <Select.Option value="KNOWN_ERROR">Known Error (KEDB)</Select.Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="rootCause" label="Root Cause Hypothesis / Analysis">
            <Input.TextArea rows={3} placeholder="Identify the root cause component or vulnerability..." />
          </Form.Item>

          <Form.Item name="workaround" label="Interim Workaround (For KEDB)">
            <Input.TextArea rows={2} placeholder="Temporary mitigation steps until permanent patch is deployed..." />
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
            <Button onClick={() => setProblemModal(false)}>Cancel</Button>
            <Button type="primary" htmlType="submit" loading={createProblemMutation.isPending} style={{ background: '#ef4444' }}>
              Create Problem Record
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Change Modal */}
      <Modal
        title="Submit Request for Change (RFC)"
        open={changeModal}
        onCancel={() => setChangeModal(false)}
        footer={null}
        destroyOnHidden
      >
        <Form 
          form={changeForm} 
          layout="vertical" 
          onFinish={(val) => createChangeMutation.mutate(val)}
        >
          <Form.Item name="title" label="Change Title" rules={[{ required: true }]}>
            <Input placeholder="e.g. Upgrade SCADA Core Host Cluster to v2.4.1" />
          </Form.Item>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="changeType" label="Change Type" rules={[{ required: true }]}>
                <Select>
                  <Select.Option value="NORMAL">Normal (CAB Review Required)</Select.Option>
                  <Select.Option value="EMERGENCY">Emergency (P1 Fix)</Select.Option>
                  <Select.Option value="STANDARD">Standard (Pre-approved)</Select.Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="riskLevel" label="Assessed Risk" rules={[{ required: true }]}>
                <Select>
                  <Select.Option value="LOW">Low Risk</Select.Option>
                  <Select.Option value="MEDIUM">Medium Risk</Select.Option>
                  <Select.Option value="HIGH">High Risk</Select.Option>
                  <Select.Option value="CRITICAL">Critical Impact</Select.Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="implementationPlan" label="Implementation & Execution Steps" rules={[{ required: true }]}>
            <Input.TextArea rows={3} placeholder="Detail execution commands, pre-flight checks, and testing window..." />
          </Form.Item>

          <Form.Item name="backoutPlan" label="Rollback / Backout Plan" rules={[{ required: true }]}>
            <Input.TextArea rows={2} placeholder="Criteria for aborting and steps to restore previous known good state..." />
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
            <Button onClick={() => setChangeModal(false)}>Cancel</Button>
            <Button type="primary" htmlType="submit" loading={createChangeMutation.isPending} style={{ background: '#2563eb' }}>
              Submit for CAB Approval
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Detail / Review Modal */}
      <Modal
        title={detailModal?.type === 'problem' ? `Problem Record: ${detailModal.data.problemKey}` : `Change RFC: ${detailModal?.data.rfcKey}`}
        open={!!detailModal}
        onCancel={() => setDetailModal(null)}
        footer={
          detailModal?.type === 'change' && detailModal.data.cabApprovalStatus === 'PENDING_CAB' ? (
            <Space direction="horizontal" size={8}>
              <Button danger onClick={() => cabApproveMutation.mutate({ id: detailModal.data.id, decision: 'REJECTED' })}>
                Reject Change
              </Button>
              <Button type="primary" style={{ background: '#10b981' }} onClick={() => cabApproveMutation.mutate({ id: detailModal.data.id, decision: 'APPROVED' })}>
                Approve Change (CAB)
              </Button>
            </Space>
          ) : (
            <Button onClick={() => setDetailModal(null)}>Close</Button>
          )
        }
      >
        {detailModal?.type === 'problem' && (
          <Descriptions column={1} bordered size="small">
            <Descriptions.Item label="Title">{detailModal.data.title}</Descriptions.Item>
            <Descriptions.Item label="Severity">
              <Tag color="red">{detailModal.data.severity}</Tag>
            </Descriptions.Item>
            <Descriptions.Item label="Status">
              <Tag color="purple">{detailModal.data.status}</Tag>
            </Descriptions.Item>
            <Descriptions.Item label="Root Cause">
              <p style={{ margin: 0 }}>{detailModal.data.rootCause || 'Under investigation'}</p>
            </Descriptions.Item>
            <Descriptions.Item label="Workaround (KEDB)">
              <div style={{ background: '#f8fafc', padding: 8, borderRadius: 4, fontFamily: 'monospace', fontSize: 12 }}>
                {detailModal.data.workaround || 'None specified'}
              </div>
            </Descriptions.Item>
          </Descriptions>
        )}

        {detailModal?.type === 'change' && (
          <Descriptions column={1} bordered size="small">
            <Descriptions.Item label="Title">{detailModal.data.title}</Descriptions.Item>
            <Descriptions.Item label="Type & Risk">
              <Tag color="blue">{detailModal.data.changeType}</Tag>
              <Tag color="orange">Risk: {detailModal.data.riskLevel}</Tag>
            </Descriptions.Item>
            <Descriptions.Item label="CAB Approval Status">
              <Badge status="processing" text={detailModal.data.cabApprovalStatus} />
            </Descriptions.Item>
            <Descriptions.Item label="Implementation Plan">
              <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: 12 }}>{detailModal.data.implementationPlan}</pre>
            </Descriptions.Item>
            <Descriptions.Item label="Backout / Rollback Plan">
              <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: 12, color: '#dc2626' }}>{detailModal.data.backoutPlan}</pre>
            </Descriptions.Item>
          </Descriptions>
        )}
      </Modal>
    </div>
  );
};

export default ProblemChangeManagement;
