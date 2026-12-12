import React from 'react';
import { Resource, Action } from '../types';
import { usePermission } from '../hooks/usePermission';
import { ShieldAlert, ArrowLeft, Lock } from 'lucide-react';
import { Button, Card, Tag } from 'antd';
import { useNavigate } from 'react-router-dom';

interface RequirePermissionProps {
  resource: Resource;
  action: Action;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export function AccessDenied({
  resource,
  action,
  reason,
}: {
  resource?: Resource;
  action?: Action;
  reason?: string;
}) {
  const navigate = useNavigate();
  const { role } = usePermission();

  return (
    <div className="min-h-[420px] flex items-center justify-center p-6">
      <Card
        className="max-w-md w-full border border-slate-200 bg-white text-slate-900 rounded-xl overflow-hidden"
        variant="borderless"
        styles={{ body: { padding: '2rem' } }}
      >
        <div className="flex flex-col items-center text-center">
          <div className="w-14 h-14 rounded-xl bg-red-50 border border-red-200 flex items-center justify-center text-red-600 mb-4">
            <ShieldAlert size={28} />
          </div>

          <Tag color="red" className="mb-3 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider">
            Access Restricted
          </Tag>

          <h3 className="text-lg font-bold text-slate-900 mb-2">Permission Required</h3>

          <p className="text-sm text-slate-500 mb-6">
            {reason || 'Your current role does not have authorization to perform this operation.'}
          </p>

          <div className="w-full bg-slate-50 rounded-xl p-3.5 border border-slate-200 mb-6 text-left space-y-1.5 text-xs text-slate-700">
            <div className="flex justify-between">
              <span className="text-slate-500">Current Role:</span>
              <span className="font-mono font-semibold text-slate-900">{role}</span>
            </div>
            {resource && (
              <div className="flex justify-between">
                <span className="text-slate-500">Target Resource:</span>
                <span className="font-mono text-slate-900">{resource}</span>
              </div>
            )}
            {action && (
              <div className="flex justify-between">
                <span className="text-slate-500">Required Action:</span>
                <span className="font-mono text-slate-900">{action}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-500">Audit Status:</span>
              <span className="font-mono text-red-600">Recorded</span>
            </div>
          </div>

          <div className="flex gap-3 w-full">
            <Button
              type="default"
              icon={<ArrowLeft size={16} />}
              onClick={() => navigate(-1)}
              className="flex-1"
            >
              Go Back
            </Button>
            <Button
              type="primary"
              icon={<Lock size={16} />}
              onClick={() => navigate('/')}
              className="flex-1"
            >
              Dashboard
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

export function RequirePermission({ resource, action, children, fallback }: RequirePermissionProps) {
  const { can, role } = usePermission();

  if (!can(resource, action)) {
    if (fallback) return <>{fallback}</>;
    return (
      <AccessDenied
        resource={resource}
        action={action}
        reason={`Role ${role} lacks '${action}' permissions on '${resource}'.`}
      />
    );
  }

  return <>{children}</>;
}
