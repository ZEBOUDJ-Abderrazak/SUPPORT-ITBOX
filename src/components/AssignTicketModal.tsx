import React, { useState } from 'react';
import { Modal, Select, Input, Form, message, Alert, Tag } from 'antd';
import { UserCheck } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { Ticket, User as IUser, Department } from '../types';
import { useAuth } from '../contexts/AuthContext';

interface AssignTicketModalProps {
  visible: boolean;
  ticket: Ticket | null;
  agents: IUser[];
  departments: Department[];
  onClose: () => void;
  onSuccess?: () => void;
}

export const AssignTicketModal: React.FC<AssignTicketModalProps> = ({
  visible,
  ticket,
  agents,
  departments,
  onClose,
  onSuccess,
}) => {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const queryClient = useQueryClient();
  const { user } = useAuth();

  if (!ticket) return null;

  const currentAgentId = ticket.assignedToUserId || ticket.assignedAgentId;
  const currentDeptId = ticket.assignedDeptId || ticket.departmentId;

  const isDeptManager = user?.role === 'DEPT_MANAGER' || user?.role === 'SUPPORT_MANAGER';
  const managerDeptId = user?.departmentId || user?.defaultDeptId;

  const availableAgents = isDeptManager
    ? agents.filter((a) => a.departmentId === managerDeptId || a.defaultDeptId === managerDeptId)
    : agents;

  const handleFinish = async (values: any) => {
    try {
      setLoading(true);
      await api.patch(`/tickets/${ticket.id}/assign`, {
        agentId: values.agentId,
        departmentId: values.departmentId,
        reason: values.reason,
      });

      message.success('Ticket assigned successfully');
      queryClient.invalidateQueries({ queryKey: ['scoped-tickets'] });
      queryClient.invalidateQueries({ queryKey: ['admin-tickets-full'] });
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
      if (onSuccess) onSuccess();
      onClose();
    } catch (err: any) {
      message.error(err.response?.data?.error || 'Failed to assign ticket');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      title={
        <div className="flex items-center gap-2.5 text-slate-900">
          <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center">
            <UserCheck size={16} />
          </div>
          <div>
            <div className="font-semibold text-base leading-tight">Assign / Reassign Ticket</div>
            <div className="text-xs text-slate-500 font-mono font-normal">{ticket.ticketKey}</div>
          </div>
        </div>
      }
      open={visible}
      onCancel={onClose}
      onOk={() => form.submit()}
      confirmLoading={loading}
      okText="Confirm Assignment"
      cancelText="Cancel"
      destroyOnHidden
    >
      <div className="mb-4 p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-700 space-y-1.5">
        <div className="font-semibold text-slate-900 text-sm mb-1 line-clamp-1">{ticket.title}</div>
        <div className="flex justify-between items-center">
          <span className="text-slate-500">Current Department:</span>
          <Tag color="blue">{ticket.assignedDept?.name || ticket.assignedDeptId || 'General'}</Tag>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-slate-500">Current Assignee:</span>
          <span className="font-semibold text-slate-900">
            {ticket.assignedAgent?.fullName || 'Unassigned'}
          </span>
        </div>
      </div>

      {isDeptManager && (
        <Alert
          type="info"
          showIcon
          className="mb-4 text-xs"
          message="Department Scoped"
          description="As a Department Manager, assignments are isolated to engineers within your designated department."
        />
      )}

      <Form
        form={form}
        layout="vertical"
        onFinish={handleFinish}
        initialValues={{
          agentId: currentAgentId || undefined,
          departmentId: currentDeptId || undefined,
          reason: '',
        }}
      >
        <Form.Item name="departmentId" label="Department">
          <Select
            placeholder="Select Department"
            disabled={isDeptManager}
            className="w-full"
            options={departments.map((d) => ({
              label: d.name,
              value: d.id,
            }))}
          />
        </Form.Item>

        <Form.Item
          name="agentId"
          label="Assigned Engineer"
          rules={[{ required: true, message: 'Please select an agent' }]}
        >
          <Select
            placeholder="Select Agent to Handle Ticket"
            className="w-full"
            showSearch
            optionFilterProp="label"
            options={availableAgents.map((a) => ({
              label: `${a.fullName} (${a.role})`,
              value: a.id,
            }))}
          />
        </Form.Item>

        <Form.Item name="reason" label="Reason for Assignment (Optional)">
          <Input.TextArea
            rows={2}
            placeholder="e.g. Assigned to Tier 2 specialist for hardware diagnostic"
          />
        </Form.Item>
      </Form>
    </Modal>
  );
};
