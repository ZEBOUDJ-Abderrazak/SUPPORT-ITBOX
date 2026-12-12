import React, { useState, useEffect } from 'react';
import { Button, Switch, Tooltip, message, Select, Modal } from 'antd';
import { ShieldCheck, RotateCcw, Save, Lock } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { Role, Resource, Action, ALL_ROLES, ALL_RESOURCES, ALL_ACTIONS } from '../types';

interface MatrixResponse {
  matrix: Record<string, Partial<Record<string, string[]>>>;
  roles: string[];
  resources: string[];
  actions: string[];
}

const RESOURCE_LABELS: Record<string, string> = {
  TICKET: 'Tickets',
  MESSAGE: 'Messages & Notes',
  ATTACHMENT: 'Attachments',
  USER: 'Users & Staff',
  DEPARTMENT: 'Departments & Groups',
  CUSTOMER: 'Customer Orgs',
  ASSET: 'IT Assets & CMDB',
  WORK_ORDER: 'Work Orders',
  CALL_LOG: 'Call Logs',
  CONTRACT: 'Service Contracts',
  INVOICE: 'Invoices',
  PAYMENT: 'Payments',
  AUTOMATION_RULE: 'Automation Rules',
  AUDIT_LOG: 'Audit Logs',
  REPORT: 'Analytics & CSAT',
  SETTINGS: 'System Settings',
};

const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: 'Super Admin',
  ADMIN: 'Admin',
  FINANCE: 'Finance',
  DEPT_MANAGER: 'Department Manager',
  AGENT_L3: 'Agent L3 (Principal)',
  AGENT_L2: 'Agent L2 (Engineer)',
  AGENT_L1: 'Agent L1 (Analyst)',
  FIELD_TECH: 'Field Technician',
  CLIENT_ADMIN: 'Client Admin',
  CLIENT_USER: 'Client User',
  TELEPHONY_OPERATOR: 'Telephony Operator',
  AUDITOR: 'Auditor',
  API_SERVICE: 'API Service',
};

export const RolePermissionsManager: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const [matrix, setMatrix] = useState<Record<string, Partial<Record<string, string[]>>>>({});
  const [selectedRole, setSelectedRole] = useState<string>(Role.AGENT_L1);
  const [draftRolePerms, setDraftRolePerms] = useState<Partial<Record<string, string[]>>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  const canEdit = user?.role === Role.SUPER_ADMIN || user?.role === Role.ADMIN;
  const isLockedRole =
    selectedRole === Role.SUPER_ADMIN && user?.role !== Role.SUPER_ADMIN;

  const fetchMatrix = async () => {
    try {
      setLoading(true);
      const res = await api.get<MatrixResponse>('/admin/permissions');
      const m = res.data?.matrix || {};
      setMatrix(m);
      setDraftRolePerms(JSON.parse(JSON.stringify(m[selectedRole] || {})));
      setDirty(false);
    } catch (err: any) {
      message.error(err?.response?.data?.error || 'Failed to load role permissions matrix');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMatrix();
  }, []);

  const handleSelectRole = (nextRole: string) => {
    setSelectedRole(nextRole);
    setDraftRolePerms(JSON.parse(JSON.stringify(matrix[nextRole] || {})));
    setDirty(false);
  };

  const hasAction = (resource: string, action: string) => {
    const actions = draftRolePerms[resource] || [];
    return actions.includes(action);
  };

  const toggleAction = (resource: string, action: string, checked: boolean) => {
    if (!canEdit || isLockedRole) return;
    if (
      selectedRole === Role.SUPER_ADMIN &&
      ['USER', 'SETTINGS', 'AUDIT_LOG'].includes(resource)
    ) {
      message.warning('Super Admin governance permissions cannot be revoked.');
      return;
    }

    setDraftRolePerms((prev) => {
      const next = { ...prev };
      const current = new Set(next[resource] || []);
      if (checked) current.add(action);
      else current.delete(action);
      if (current.size === 0) {
        delete next[resource];
      } else {
        next[resource] = Array.from(current);
      }
      return next;
    });
    setDirty(true);
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      const res = await api.put('/admin/permissions', {
        role: selectedRole,
        permissions: draftRolePerms,
      });
      if (res.data?.matrix) {
        setMatrix(res.data.matrix);
        setDraftRolePerms(JSON.parse(JSON.stringify(res.data.matrix[selectedRole] || {})));
      }
      setDirty(false);
      await refreshUser();
      message.success(`Updated live permissions for ${ROLE_LABELS[selectedRole] || selectedRole}`);
    } catch (err: any) {
      message.error(err?.response?.data?.error || 'Failed to update permissions');
    } finally {
      setSaving(false);
    }
  };

  const handleResetRole = () => {
    Modal.confirm({
      title: `Reset ${ROLE_LABELS[selectedRole] || selectedRole} to default policy?`,
      content: 'All custom permission overrides for this role will revert to factory enterprise RBAC defaults.',
      okText: 'Reset Role',
      cancelText: 'Cancel',
      onOk: async () => {
        try {
          setSaving(true);
          const res = await api.post('/admin/permissions/reset', { role: selectedRole });
          if (res.data?.matrix) {
            setMatrix(res.data.matrix);
            setDraftRolePerms(JSON.parse(JSON.stringify(res.data.matrix[selectedRole] || {})));
          }
          setDirty(false);
          await refreshUser();
          message.success('Permissions restored to enterprise defaults');
        } catch (err: any) {
          message.error(err?.response?.data?.error || 'Failed to reset permissions');
        } finally {
          setSaving(false);
        }
      },
    });
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-6 py-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} className="text-blue-600" />
            <h3 className="text-base font-semibold text-slate-900 m-0">
              Live Role Permissions Policy
            </h3>
          </div>
          <p className="text-xs text-slate-500 mt-1 mb-0">
            Configure resource-level privileges enforced on the API server and synced to user sessions.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <Select
            value={selectedRole}
            onChange={handleSelectRole}
            style={{ width: 220 }}
            options={ALL_ROLES.map((r) => ({
              value: r,
              label: `${ROLE_LABELS[r] || r} (${r})`,
            }))}
          />
          {canEdit && (
            <>
              <Button
                icon={<RotateCcw size={14} />}
                onClick={handleResetRole}
                disabled={saving || isLockedRole}
              >
                Reset Default
              </Button>
              <Button
                type="primary"
                icon={<Save size={14} />}
                onClick={handleSave}
                loading={saving}
                disabled={!dirty || isLockedRole}
              >
                Save Policy
              </Button>
            </>
          )}
        </div>
      </div>

      {isLockedRole && (
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex items-center gap-2 text-xs text-slate-600">
          <Lock size={14} className="text-slate-500" />
          <span>Only a Super Admin account can modify Super Admin permissions.</span>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <th className="py-3 px-6 w-56">Resource</th>
              {ALL_ACTIONS.map((action) => (
                <th key={action} className="py-3 px-3 text-center capitalize">
                  {action}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {loading ? (
              <tr>
                <td colSpan={ALL_ACTIONS.length + 1} className="py-10 text-center text-slate-400">
                  Loading permissions matrix...
                </td>
              </tr>
            ) : (
              ALL_RESOURCES.map((resKey) => {
                const lockedCore =
                  selectedRole === Role.SUPER_ADMIN &&
                  ['USER', 'SETTINGS', 'AUDIT_LOG'].includes(resKey);

                return (
                  <tr key={resKey} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-6">
                      <div className="font-medium text-slate-900">
                        {RESOURCE_LABELS[resKey] || resKey}
                      </div>
                      <div className="text-xs font-mono text-slate-400">{resKey}</div>
                    </td>
                    {ALL_ACTIONS.map((action) => {
                      const active = hasAction(resKey, action);
                      const disabled = !canEdit || isLockedRole || lockedCore;
                      return (
                        <td key={action} className="py-3 px-3 text-center">
                          <Tooltip
                            title={
                              disabled
                                ? lockedCore
                                  ? 'Protected governance right'
                                  : 'Read-only policy view'
                                : `${active ? 'Revoke' : 'Grant'} ${action} on ${resKey}`
                            }
                          >
                            <Switch
                              size="small"
                              checked={active}
                              disabled={disabled}
                              onChange={(checked) => toggleAction(resKey, action, checked)}
                            />
                          </Tooltip>
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default RolePermissionsManager;
