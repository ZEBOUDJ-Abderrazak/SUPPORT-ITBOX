import { Form, Input, Button, notification } from 'antd';
import { LockOutlined, MailOutlined } from '@ant-design/icons';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate, Link } from 'react-router-dom';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form] = Form.useForm();

  const onFinish = async (values: { email: string; password: string }) => {
    try {
      const user = await login(values.email, values.password);
      notification.success({ message: 'Success', description: `Welcome back, ${user.fullName || user.email}!` });
      const role = user.role;
      if (role === 'ADMIN' || role === 'AGENT') navigate('/dashboard');
      else navigate('/portal');
    } catch (err) {
      notification.error({ message: 'Error', description: 'Invalid email or password' });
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
          <div style={{ fontSize: 36, marginBottom: 8 }}>👋</div>
          <h2>Welcome back</h2>
          <p className="subtitle">Sign in to your account to continue</p>
        </div>

        <Form form={form} layout="vertical" onFinish={onFinish} size="large">
          <Form.Item name="email" label="Email Address" rules={[{ required: true, type: 'email' }]}>
            <Input prefix={<MailOutlined />} placeholder="you@company.com" />
          </Form.Item>
          <Form.Item name="password" label="Password" rules={[{ required: true }]}>
            <Input.Password prefix={<LockOutlined />} placeholder="••••••••" />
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
              Sign In
            </Button>
          </Form.Item>
        </Form>

        <div style={{ textAlign: 'center', marginTop: 24, color: '#64748b' }}>
          Don't have an account?{' '}
          <Link to="/register" style={{ color: '#6366f1', fontWeight: 600 }}>
            Create one free
          </Link>
        </div>
      </div>
    </div>
  );
}
