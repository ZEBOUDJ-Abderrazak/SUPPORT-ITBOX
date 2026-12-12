import React, { useState } from 'react';
import { Tooltip, message } from 'antd';
import { Shield, ChevronDown, ChevronUp } from 'lucide-react';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';

interface RoleOption {
  id: string;
  role: string;
  label: string;
  email: string;
  pass: string;
  desc: string;
  targetPath: string;
}

const ROLES: RoleOption[] = [
  { id: 'super-admin', role: 'SUPER_ADMIN', label: 'Super Admin', email: 'superadmin@itbox.pro', pass: 'super_admin123', desc: 'System config, full access across all tenants & policies', targetPath: '/dashboard' },
  { id: 'admin', role: 'ADMIN', label: 'Admin', email: 'admin@example.com', pass: 'admin123', desc: 'Full ops, all departments, user and assignment governance', targetPath: '/dashboard' },
  { id: 'finance', role: 'FINANCE', label: 'Finance', email: 'finance@itbox.pro', pass: 'finance123', desc: 'All invoices, payments, contracts; read-only on tickets', targetPath: '/dashboard' },
  { id: 'dept-manager', role: 'DEPT_MANAGER', label: 'Dept Manager', email: 'manager@itbox.pro', pass: 'dept_manager123', desc: 'Full CRUD within own department (Network) and its agents', targetPath: '/dashboard' },
  { id: 'agent-l3', role: 'AGENT_L3', label: 'Tier 3 Architect', email: 'agent-l3@itbox.pro', pass: 'agent_l3123', desc: 'Tier 3 Principal Architect: critical outages, RCA, escalation', targetPath: '/dashboard' },
  { id: 'cyber-l2', role: 'AGENT_L2', label: 'Cyber L2', email: 'cyber-l2@itbox.pro', pass: 'agent_l2123', desc: 'Cybersecurity SOC Engineer L2: dept tickets, incident response', targetPath: '/dashboard' },
  { id: 'cyber-l1', role: 'AGENT_L1', label: 'Cyber L1', email: 'cyber-l1@itbox.pro', pass: 'agent_l1123', desc: 'Cybersecurity SOC Analyst L1: claim unassigned, handover release', targetPath: '/dashboard' },
  { id: 'network-l2', role: 'AGENT_L2', label: 'Network L2 (Fidelity)', email: 'agent-l2@itbox.pro', pass: 'agent_l2123', desc: 'Dedicated Client Fidelity Engineer (James Wilson)', targetPath: '/dashboard' },
  { id: 'network-l1', role: 'AGENT_L1', label: 'Network L1', email: 'agent-l1@itbox.pro', pass: 'agent_l1123', desc: 'Junior Network Analyst: own claimed and unassigned dept tickets', targetPath: '/dashboard' },
  { id: 'field-tech', role: 'FIELD_TECH', label: 'Field Tech', email: 'tech@example.com', pass: 'field_tech123', desc: 'Assigned work orders and linked incident tickets only', targetPath: '/dashboard' },
  { id: 'client-admin', role: 'CLIENT_ADMIN', label: 'Client Admin', email: 'client@example.com', pass: 'client_admin123', desc: 'Own organization tickets, contracts, and invoices only', targetPath: '/portal' },
  { id: 'client-user', role: 'CLIENT_USER', label: 'Client User', email: 'client-user@itbox.pro', pass: 'client_user123', desc: 'Own created tickets and portal invoices only', targetPath: '/portal' },
  { id: 'telephony', role: 'TELEPHONY_OPERATOR', label: 'Telephony', email: 'telephony@itbox.pro', pass: 'telephony_operator123', desc: 'Call center logs and customer lookup; no ticket edits', targetPath: '/dashboard' },
  { id: 'auditor', role: 'AUDITOR', label: 'Auditor', email: 'auditor@itbox.pro', pass: 'auditor123', desc: 'Global read-only governance across audit logs and telemetry', targetPath: '/dashboard' },
  { id: 'api-service', role: 'API_SERVICE', label: 'API Service', email: 'api-service@itbox.pro', pass: 'api_service123', desc: 'Scoped machine integration identity', targetPath: '/dashboard' },
];

export const RoleSwitcherBar: React.FC = () => {
  const isEnabled = import.meta.env.DEV || import.meta.env.VITE_ENABLE_ROLE_SWITCHER === 'true';
  const { user, switchSession } = useAuth();
  const [switching, setSwitching] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  if (!isEnabled) return null;

  const currentRole = user?.role || 'UNAUTHENTICATED';

  const handleSwitchRole = async (target: RoleOption) => {
    try {
      setSwitching(true);
      const res = await axios.post('/api/auth/login', {
        email: target.email,
        password: target.pass,
      });

      if (res.data?.token && res.data?.user) {
        switchSession(res.data.token, res.data.user);
        queryClient.clear();
        message.success(`Switched session to ${target.label}`);
        setExpanded(false);
        navigate(target.targetPath, { replace: true });
      }
    } catch (err: any) {
      message.error(err.response?.data?.error || 'Role switch failed');
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div className="bg-white border-b border-slate-200 text-slate-700 text-xs px-4 py-1.5 z-50">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
          <Shield size={13} className="text-blue-600 shrink-0" />
          <span className="font-semibold text-slate-900">Sandbox Role Simulator</span>
          <span className="text-slate-300" aria-hidden="true">/</span>
          <span className="font-mono text-[11px] font-semibold text-blue-600">
            {currentRole}
          </span>
          {user?.email && (
            <span className="text-slate-500 hidden sm:inline text-[11px]">
              ({user.email})
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setExpanded(prev => !prev)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100 hover:text-slate-900 cursor-pointer transition-colors"
        >
          <span>{expanded ? 'Hide Roles' : 'Switch Role'}</span>
          {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
        </button>
      </div>

      {expanded && (
        <div className="flex items-center gap-1.5 overflow-x-auto pt-2 pb-1 mt-1.5 border-t border-slate-100">
          {ROLES.map(r => {
            const isActive = user?.email === r.email;
            return (
              <Tooltip key={r.id} title={`${r.desc} (${r.email})`}>
                <button
                  type="button"
                  onClick={() => handleSwitchRole(r)}
                  disabled={switching}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                    isActive
                      ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {r.label}
                </button>
              </Tooltip>
            );
          })}
        </div>
      )}
    </div>
  );
};
