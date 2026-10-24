import { Form, Input, Button, notification } from 'antd';
import { MailOutlined, LockOutlined, UserOutlined } from '@ant-design/icons';
import { useNavigate, Link } from 'react-router-dom';
import api from '../services/api';

export default function Register() {
  const navigate = useNavigate();
  const [form] = Form.useForm();

  const onFinish = async (values: { email: string; password: string; fullName: string }) => {
    try {
      await api.post('/auth/register', {
        email: values.email,
        password: values.password,
        fullName: values.fullName,
      });
      notification.success('Account created! Please sign in.');
      navigate('/login');
    } catch (err) {
      const error = err as { response?: { data?: { error?: string } } };
      notification.error(error?.response?.data?.error || 'Registration failed');
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-brand">
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24 }}>
          <div style={{ 
            width: 48, height: 48, borderRadius: 12, 
            background: 'linear-gradient(135deg, #0ea5e9, #1e3a8a)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 24, fontWeight: 900, color: '#fff',
            boxShadow: '0 4px 20px rgba(14, 165, 233, 0.4)'
          }}>
            S
          </div>
          <div style={{ fontSize: 32, fontWeight: 900, letterSpacing: '4px', color: '#fff' }}>
            SYNAPS
          </div>
        </div>
        <h1 style={{ fontSize: 42, background: 'linear-gradient(135deg, #38bdf8, #eff6ff)', WebkitBackgroundClip: 'text' }}>
          CONNECTING INTELLIGENCE.<br />DELIVERING EXCELLENCE.
        </h1>
        <p style={{ marginTop: 8, fontSize: 16, letterSpacing: '1px', textTransform: 'uppercase', color: '#38bdf8', fontWeight: 700 }}>
          SECURE. SMART. CONNECTED.
        </p>
        <p style={{ marginTop: 16, maxWidth: 500 }}>
          SYNAPS brings all the essential technologies together to build secure, reliable and smart solutions for your business. From infrastructure to applications, we connect, protect and optimize everything.
        </p>

        <div className="feature-list" style={{ marginTop: 32, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px 24px' }}>
          {[
            { icon: '🛡️', label: 'SECURITY', desc: 'System, Network & CCTV' },
            { icon: '📈', label: 'YIELD', desc: 'Cloud Storage & ROI' },
            { icon: '🌐', label: 'NETWORKING', desc: 'Enterprise Connectivity' },
            { icon: '💻', label: 'APPLICATIONS', desc: 'Smart Business Software' },
            { icon: '⚡', label: 'PROXIMITY', desc: 'Virtualization & Servers' },
            { icon: '🛠️', label: 'SOLUTIONS', desc: 'Custom Problem Solving' },
          ].map(f => (
            <div className="feature-item" key={f.label} style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
              <div className="feature-icon" style={{ background: 'rgba(14, 165, 233, 0.15)', color: '#38bdf8', minWidth: 36 }}>{f.icon}</div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 13, letterSpacing: '0.5px' }}>{f.label}</div>
                <div style={{ fontSize: 12, color: '#94a3b8' }}>{f.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="auth-form-panel">
        <div style={{ marginBottom: 32 }}>
          <div style={{ fontSize: 36, marginBottom: 8 }}>🚀</div>
          <h2>Create your account</h2>
          <p className="subtitle">Get started in less than a minute</p>
        </div>

        <Form form={form} layout="vertical" onFinish={onFinish} size="large">
          <Form.Item name="fullName" label="Full Name" rules={[{ required: true }]}>
            <Input prefix={<UserOutlined />} placeholder="John Doe" />
          </Form.Item>
          <Form.Item name="email" label="Email Address" rules={[{ required: true, type: 'email' }]}>
            <Input prefix={<MailOutlined />} placeholder="you@company.com" />
          </Form.Item>
          <Form.Item name="password" label="Password" rules={[{ required: true, min: 6, message: 'Minimum 6 characters' }]}>
            <Input.Password prefix={<LockOutlined />} placeholder="At least 6 characters" />
          </Form.Item>
          <Form.Item
            name="confirm"
            label="Confirm Password"
            dependencies={['password']}
            rules={[
              { required: true },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('password') === value) return Promise.resolve();
                  return Promise.reject(new Error('Passwords do not match'));
                },
              }),
            ]}
          >
            <Input.Password prefix={<LockOutlined />} placeholder="Repeat password" />
          </Form.Item>
          <Form.Item style={{ marginTop: 8 }}>
            <Button
              type="primary"
              htmlType="submit"
              block
              style={{
                height: 48,
                background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                border: 'none',
                borderRadius: 10,
                fontWeight: 600,
                fontSize: 16,
              }}
            >
              Create Account
            </Button>
          </Form.Item>
        </Form>

        <div style={{ textAlign: 'center', marginTop: 24, color: '#64748b' }}>
          Already have an account?{' '}
          <Link to="/login" style={{ color: '#6366f1', fontWeight: 600 }}>Sign in</Link>
        </div>
      </div>
    </div>
  );
}
