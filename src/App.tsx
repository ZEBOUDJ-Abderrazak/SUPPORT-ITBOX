import { ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App as AntdApp, ConfigProvider, theme, message, notification, Modal } from 'antd';
import Login from './pages/Login';
import Register from './pages/Register';
import ClientPortal from './pages/ClientPortal';
import AdminDashboard from './pages/AdminDashboard';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider, useTheme } from './contexts/ThemeContext';
import { RoleSwitcherBar } from './components/RoleSwitcherBar';
import './index.css';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 10000 } },
});

function AntdGlobalBridge() {
  const staticApp = AntdApp.useApp();
  if (staticApp) {
    Object.assign(message, staticApp.message);
    Object.assign(notification, staticApp.notification);
    Object.assign(Modal, staticApp.modal);
  }
  return null;
}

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

function PrivateRoute({ children, roles }: { children: ReactNode; roles?: string[] }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 text-sm font-medium">
        Loading ITBOX Support Pro...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.some(r => r === user.role)) {
    return <Navigate to="/portal" replace />;
  }
  return (
    <>
      <RoleSwitcherBar />
      {children}
    </>
  );
}

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (staffRoles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return <Navigate to="/portal" replace />;
}

function ThemedShell() {
  const { isDark } = useTheme();

  return (
    <ConfigProvider
      theme={{
        algorithm: isDark ? theme.darkAlgorithm : theme.defaultAlgorithm,
        token: isDark
          ? {
              colorPrimary: '#3b82f6',
              borderRadius: 8,
              colorBgContainer: '#0f172a',
              colorBgElevated: '#1e293b',
              colorBorder: '#1e293b',
              colorText: '#f8fafc',
              colorTextSecondary: '#94a3b8',
              fontFamily: '"DM Sans", -apple-system, BlinkMacSystemFont, sans-serif',
            }
          : {
              colorPrimary: '#2563eb',
              borderRadius: 8,
              colorBgContainer: '#ffffff',
              colorBgElevated: '#ffffff',
              colorBorder: '#e2e8f0',
              colorText: '#0f172a',
              colorTextSecondary: '#475569',
              fontFamily: '"DM Sans", -apple-system, BlinkMacSystemFont, sans-serif',
            },
      }}
    >
      <AntdApp>
        <AntdGlobalBridge />
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/" element={<RootRedirect />} />
                <Route
                  path="/portal"
                  element={
                    <PrivateRoute>
                      <ClientPortal />
                    </PrivateRoute>
                  }
                />
                <Route
                  path="/dashboard"
                  element={
                    <PrivateRoute roles={staffRoles}>
                      <AdminDashboard />
                    </PrivateRoute>
                  }
                />
                <Route path="/admin" element={<Navigate to="/dashboard" replace />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </QueryClientProvider>
      </AntdApp>
    </ConfigProvider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ThemedShell />
    </ThemeProvider>
  );
}
