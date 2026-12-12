import React, { useState } from 'react';
import { Table, Button, Modal, Select, Input, message, Popconfirm, Tag, Avatar } from 'antd';
import { UserPlus, Trash2, UserCheck, ShieldCheck, Mail, Phone } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { usePermission } from '../hooks/usePermission';
import { Resource, Action } from '../types';

interface AssignedAgentsTabProps {
  organizationId: string;
  organizationName: string;
}

export const AssignedAgentsTab: React.FC<AssignedAgentsTabProps> = ({
  organizationId,
  organizationName,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedAgentId, setSelectedAgentId] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const { can } = usePermission();
  const queryClient = useQueryClient();

  const { data: links = [], isLoading } = useQuery({
    queryKey: ['customer-agents', organizationId],
    queryFn: async () => {
      const res = await api.get(`/customers/${organizationId}/agents`);
      return Array.isArray(res.data) ? res.data : [];
    },
    enabled: Boolean(organizationId),
  });

  const { data: allUsers = [] } = useQuery({
    queryKey: ['all-users'],
    queryFn: async () => {
      const res = await api.get('/users');
      return Array.isArray(res.data) ? res.data : [];
    },
  });

  const staffAgents = allUsers.filter((u: any) =>
    ['SUPER_ADMIN', 'ADMIN', 'AGENT_L3', 'AGENT_L2', 'AGENT_L1', 'FIELD_TECH', 'DEPT_MANAGER', 'AGENT'].includes(u.role)
  );

  const linkMutation = useMutation({
    mutationFn: async () => {
      return api.post(`/customers/${organizationId}/agents`, {
        agentId: selectedAgentId,
        notes,
      });
    },
    onSuccess: () => {
      message.success('Dedicated agent assigned to customer organization');
      queryClient.invalidateQueries({ queryKey: ['customer-agents', organizationId] });
      setIsModalOpen(false);
      setSelectedAgentId('');
      setNotes('');
    },
    onError: (err: any) => {
      message.error(err.response?.data?.error || 'Failed to assign agent');
    },
  });

  const unlinkMutation = useMutation({
    mutationFn: async (agentId: string) => {
      return api.delete(`/customers/${organizationId}/agents/${agentId}`);
    },
    onSuccess: () => {
      message.success('Agent unlinked from customer organization');
      queryClient.invalidateQueries({ queryKey: ['customer-agents', organizationId] });
    },
    onError: (err: any) => {
      message.error(err.response?.data?.error || 'Failed to unlink agent');
    },
  });

  const columns = [
    {
      title: 'Agent',
      key: 'agent',
      render: (_: any, record: any) => {
        const agent = record.agent;
        if (!agent) return <span className="text-slate-400">Unknown Agent</span>;
        return (
          <div className="flex items-center gap-3">
            <Avatar className="bg-blue-600 text-white font-bold">
              {agent.fullName?.charAt(0) || 'A'}
            </Avatar>
            <div>
              <div className="font-semibold text-slate-900">{agent.fullName}</div>
              <div className="text-xs text-slate-500 flex items-center gap-2">
                <span className="flex items-center gap-1"><Mail size={12} /> {agent.email}</span>
                {agent.phone && <span className="flex items-center gap-1"><Phone size={12} /> {agent.phone}</span>}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      title: 'Role',
      dataIndex: ['agent', 'role'],
      key: 'role',
      render: (role: string) => (
        <Tag color="blue" className="font-mono text-xs">
          {role || 'AGENT'}
        </Tag>
      ),
    },
    {
      title: 'Assignment Scope & Notes',
      dataIndex: 'notes',
      key: 'notes',
      render: (text: string) => (
        <span className="text-xs text-slate-600">{text || 'Dedicated Technical Lead'}</span>
      ),
    },
    {
      title: 'Assigned Date',
      dataIndex: 'assignedAt',
      key: 'assignedAt',
      render: (date: string) => (
        <span className="text-xs text-slate-500 tabular-nums">
          {date ? new Date(date).toLocaleDateString() : 'Active'}
        </span>
      ),
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_: any, record: any) => {
        if (!can(Resource.CUSTOMER, Action.UPDATE)) return null;
        return (
          <Popconfirm
            title="Unlink Agent"
            description="Are you sure you want to remove this assigned agent?"
            onConfirm={() => unlinkMutation.mutate(record.agentId)}
            okText="Yes, Remove"
            cancelText="Cancel"
          >
            <Button
              type="text"
              danger
              icon={<Trash2 size={16} />}
            />
          </Popconfirm>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-slate-200">
        <div>
          <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2 m-0">
            <ShieldCheck size={16} className="text-blue-600" />
            Dedicated Account Engineers &amp; Assigned Agents
          </h4>
          <p className="text-xs text-slate-500 mt-1 mb-0">
            Engineers specifically linked to {organizationName} for VIP response and priority ticket routing.
          </p>
        </div>
        {can(Resource.CUSTOMER, Action.UPDATE) && (
          <Button
            type="primary"
            icon={<UserPlus size={15} />}
            onClick={() => setIsModalOpen(true)}
            className="whitespace-nowrap"
          >
            Assign Agent
          </Button>
        )}
      </div>

      <Table
        dataSource={Array.isArray(links) ? links : []}
        columns={columns}
        rowKey="id"
        loading={isLoading}
        pagination={false}
      />

      <Modal
        title={
          <div className="flex items-center gap-2 text-slate-900">
            <UserCheck size={18} className="text-blue-600" />
            <span>Assign Dedicated Agent to {organizationName}</span>
          </div>
        }
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        onOk={() => linkMutation.mutate()}
        confirmLoading={linkMutation.isPending}
        okButtonProps={{ disabled: !selectedAgentId }}
        destroyOnHidden
      >
        <div className="space-y-4 text-xs text-slate-700 pt-2">
          <div>
            <label className="block mb-1.5 font-medium text-slate-700">Select Engineer / Agent</label>
            <Select
              className="w-full"
              placeholder="Search and choose an agent"
              value={selectedAgentId || undefined}
              onChange={(val) => setSelectedAgentId(val)}
              showSearch
              optionFilterProp="label"
              options={staffAgents.map((ag: any) => ({
                label: `${ag.fullName} (${ag.role}) - ${ag.email}`,
                value: ag.id,
              }))}
            />
          </div>

          <div>
            <label className="block mb-1.5 font-medium text-slate-700">Assignment Scope &amp; Notes</label>
            <Input.TextArea
              rows={3}
              placeholder="e.g. Primary network architect, handles FortiGate firewall cluster and SLA escalations."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
};
