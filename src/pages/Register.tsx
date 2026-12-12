import { Form, Input, Button, notification } from 'antd';
import { MailOutlined, LockOutlined, UserOutlined, PhoneOutlined, BankOutlined } from '@ant-design/icons';
import { Check, ShieldCheck } from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../services/api';

export default function Register() {
  const navigate = useNavigate();
  const [form] = Form.useForm();

  const onFinish = async (values: { email: string; password: string; fullName: string; phone?: string; organizationName?: string }) => {
    try {
      await api.post('/auth/register', {
        email: values.email,
        password: values.password,
        fullName: values.fullName,
        phone: values.phone,
        organizationName: values.organizationName,
      });
      notification.success({ message: 'Account created', description: 'Registration complete. Please sign in.' });
      navigate('/login');
    } catch (err) {
      const error = err as { response?: { data?: { error?: string } } };
      notification.error({ message: 'Registration Error', description: error?.response?.data?.error || 'Registration failed' });
    }
  };

  const benefits = [
    '24/7 Web & Mobile Support Ticket Creation',
    'Real-Time Live Chat with Assigned Engineers',
    'On-Site Field Service Tracking & Arrival Windows',
    'Transparent Billing with Invoices in DZD Currency',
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
              Enterprise IT Service Management & Client Portal
            </div>
          </div>
        </div>

        <h1>
          Join the Enterprise
          <br />
          Support Network.
        </h1>
        <p className="text-slate-600 text-base max-w-xl leading-relaxed mb-8">
          Rapid incident resolution, direct technician access, and complete equipment transparency for your organization.
        </p>

        <div className="p-6 bg-white rounded-xl border border-slate-200 max-w-xl">
          <h4 className="text-sm font-semibold text-slate-900 mb-4 mt-0">
            Included with Customer Portal
          </h4>
          <ul className="list-none p-0 m-0 flex flex-col gap-3 text-slate-600 text-sm">
            {benefits.map((b) => (
              <li key={b} className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <Check size={13} />
                </span>
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="auth-form-panel">
        <div className="mb-6">
          <div className="flex items-center gap-2 text-xs font-medium text-blue-600 mb-2">
            <ShieldCheck size={15} />
            <span>Customer Organization Onboarding</span>
          </div>
          <h2>Create Customer Account</h2>
          <p className="subtitle">Set up your profile to submit and manage support requests.</p>
        </div>

        <Form form={form} layout="vertical" onFinish={onFinish} size="large">
          <Form.Item name="fullName" label={<span className="text-xs font-semibold text-slate-700">Full Name</span>} rules={[{ required: true, message: 'Please enter your full name' }]}>
            <Input prefix={<UserOutlined className="text-slate-400" />} placeholder="e.g. Karim Bouzid" />
          </Form.Item>
          <Form.Item name="organizationName" label={<span className="text-xs font-semibold text-slate-700">Company / Organization Name</span>}>
            <Input prefix={<BankOutlined className="text-slate-400" />} placeholder="e.g. SARL Atlas Logistics" />
          </Form.Item>
          <Form.Item name="email" label={<span className="text-xs font-semibold text-slate-700">Work Email Address</span>} rules={[{ required: true, type: 'email', message: 'Valid work email required' }]}>
            <Input prefix={<MailOutlined className="text-slate-400" />} placeholder="name@company.dz" />
          </Form.Item>
          <Form.Item name="phone" label={<span className="text-xs font-semibold text-slate-700">Phone / Mobile Number</span>}>
            <Input prefix={<PhoneOutlined className="text-slate-400" />} placeholder="+213 550 00 00 00" />
          </Form.Item>
          <Form.Item name="password" label={<span className="text-xs font-semibold text-slate-700">Password</span>} rules={[{ required: true, min: 6, message: 'Minimum 6 characters' }]}>
            <Input.Password prefix={<LockOutlined className="text-slate-400" />} placeholder="••••••••" />
          </Form.Item>

          <Form.Item className="mt-2 mb-0">
            <Button
              type="primary"
              htmlType="submit"
              block
              className="h-11 font-semibold text-sm bg-blue-600 hover:bg-blue-700 border-none"
            >
              Complete Registration
            </Button>
          </Form.Item>
        </Form>

        <div className="text-center mt-6 text-sm text-slate-500">
          Already have an account?{' '}
          <Link to="/login" className="text-blue-600 font-semibold hover:underline">
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
