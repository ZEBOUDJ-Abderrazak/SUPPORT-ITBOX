import { useState } from 'react';
import { Form, Input, Button, notification } from 'antd';
import { LockOutlined, MailOutlined } from '@ant-design/icons';
import {
  ShieldCheck,
  PhoneCall,
  Wrench,
  Server,
  MessageSquare,
  Clock,
  Receipt,
  Crown,
  Headphones,
  Building2,
  Landmark,
  Layers,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate, Link } from 'react-router-dom';

const staffRoles = [
  'SUPER_ADMIN',
  'ADMIN',
  'FINANCE',
  'DEPT_MANAGER',
  'AGENT_L3',
  'AGENT_L2',
  'AGENT_L1',
  'FIELD_TECH',
  'TELEPHONY_OPERATOR',
  'AUDITOR',
  'API_SERVICE',
  'COMPANY_ADMIN',
  'SUPPORT_MANAGER',
  'AGENT',
  'NETWORK_ENG',
  'CYBER_ENG',
];

const DEMO_ACCOUNTS = [
  { key: 'admin', label: 'Admin', email: 'admin@example.com', pass: 'admin123', icon: Crown },
  { key: 'manager', label: 'Dept Manager', email: 'manager@itbox.pro', pass: 'dept_manager123', icon: Layers },
  { key: 'l3', label: 'Tier 3 Architect', email: 'agent-l3@itbox.pro', pass: 'agent_l3123', icon: ShieldCheck },
  { key: 'l2', label: 'Cyber L2', email: 'cyber-l2@itbox.pro', pass: 'agent_l2123', icon: Headphones },
  { key: 'l1', label: 'Network L1', email: 'agent-l1@itbox.pro', pass: 'agent_l1123', icon: Headphones },
  { key: 'tech', label: 'Field Tech', email: 'tech@example.com', pass: 'field_tech123', icon: Wrench },
  { key: 'finance', label: 'Finance', email: 'finance@itbox.pro', pass: 'finance123', icon: Landmark },
  { key: 'client', label: 'Client Portal', email: 'client@example.com', pass: 'client_admin123', icon: Building2 },
];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);

  const onFinish = async (values: { email: string; password: string }) => {
    try {
      setSubmitting(true);
      const user = await login(values.email, values.password);
      notification.success({
        message: 'Signed in',
        description: `Welcome back, ${user.fullName || user.email}`,
      });
      if (staffRoles.includes(user.role)) navigate('/dashboard');
      else navigate('/portal');
    } catch {
      notification.error({
        message: 'Authentication Failed',
        description: 'Invalid email or password, or account is suspended.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoFill = (email: string, password: string) => {
    form.setFieldsValue({ email, password });
  };

  const capabilities = [
    { icon: PhoneCall, label: 'VoIP & Call Dispatch', desc: 'Integrated telephony & callback logs' },
    { icon: Wrench, label: 'Field Service', desc: 'On-site technician work orders & SLAs' },
    { icon: Server, label: 'CMDB Inventory', desc: 'Servers, firewalls, OT & app services' },
    { icon: MessageSquare, label: 'Live Collaboration', desc: 'Public client replies & internal notes' },
    { icon: Clock, label: 'Atomic Escalation', desc: 'L1 to L3 tier routing & SLA locks' },
    { icon: Receipt, label: 'Financial Governance', desc: 'Multi-currency invoicing & contracts' },
  ];

  return (
    <div className="auth-container">
      <div className="auth-brand">
        <div className="flex items-center gap-4 mb-8">
          <div className="w-11 h-11 rounded-xl bg-blue-600 flex items-center justify-center text-white font-display font-bold text-base tracking-tight">
            ITB
          </div>
          <div>
            <div className="font-display text-xl font-bold text-slate-900 tracking-tight leading-none">
              ITBOX <span className="text-blue-600 font-semibold">Support Pro</span>
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Enterprise IT & OT Service Management
            </div>
          </div>
        </div>

        <h1>
          Resilient Operations.
          <br />
          Scoped Accountability.
        </h1>
        <p className="text-slate-600 text-base max-w-xl leading-relaxed mb-8">
          Unified incident response, tiered engineering escalation, CMDB telemetry, customer satisfaction scoring, and immutable audit governance across every department.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
          {capabilities.map(item => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="flex items-start gap-3 p-4 rounded-xl bg-white border border-slate-200"
              >
                <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <Icon size={17} />
                </div>
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {item.label}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">{item.desc}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="auth-form-panel">
        <div className="mb-6">
          <div className="flex items-center gap-2 text-xs font-medium text-blue-600 mb-2">
            <ShieldCheck size={15} />
            <span>Enterprise Workspace Sign-In</span>
          </div>
          <h2>Sign in to ITBOX</h2>
          <p className="subtitle">Select a verified role preset or sign in with your work credentials.</p>
        </div>

        <div className="mb-6 p-4 rounded-xl bg-slate-50 border border-slate-200">
          <div className="text-xs font-semibold text-slate-600 mb-2.5">
            Role Presets
          </div>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map(acc => {
              const Icon = acc.icon;
              return (
                <button
                  key={acc.key}
                  type="button"
                  onClick={() => handleDemoFill(acc.email, acc.pass)}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:border-blue-500 hover:bg-blue-50/60 text-left text-xs font-medium text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Icon size={14} className="text-blue-600 shrink-0" />
                  <span className="truncate">{acc.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <Form form={form} layout="vertical" onFinish={onFinish} size="large">
          <Form.Item
            name="email"
            label={<span className="text-xs font-semibold text-slate-700">Work Email Address</span>}
            rules={[{ required: true, type: 'email', message: 'Enter a valid email address' }]}
          >
            <Input prefix={<MailOutlined className="text-slate-400" />} placeholder="name@company.dz" />
          </Form.Item>
          <Form.Item
            name="password"
            label={<span className="text-xs font-semibold text-slate-700">Password</span>}
            rules={[{ required: true, message: 'Password is required' }]}
          >
            <Input.Password prefix={<LockOutlined className="text-slate-400" />} placeholder="••••••••" />
          </Form.Item>
          <Form.Item className="mt-2 mb-0">
            <Button
              type="primary"
              htmlType="submit"
              block
              loading={submitting}
              className="h-11 font-semibold text-sm bg-blue-600 hover:bg-blue-700 border-none"
            >
              Sign In to Workspace
            </Button>
          </Form.Item>
        </Form>

        <div className="text-center mt-6 text-sm text-slate-500">
          Need customer portal access?{' '}
          <Link to="/register" className="text-blue-600 font-semibold hover:underline">
            Register organization
          </Link>
        </div>
      </div>
    </div>
  );
}
