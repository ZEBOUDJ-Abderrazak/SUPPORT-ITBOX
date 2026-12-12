import React, { useState } from 'react';
import { Modal, Input } from 'antd';
import { AlertTriangle } from 'lucide-react';

interface ConfirmActionDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  requireReason?: boolean;
  reasonPlaceholder?: string;
  loading?: boolean;
  onConfirm: (reason?: string) => void;
  onCancel: () => void;
}

export const ConfirmActionDialog: React.FC<ConfirmActionDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  danger = false,
  requireReason = false,
  reasonPlaceholder = 'Provide an operational reason for the audit trail...',
  loading = false,
  onConfirm,
  onCancel,
}) => {
  const [reason, setReason] = useState('');

  const handleOk = () => {
    if (requireReason && !reason.trim()) return;
    onConfirm(reason.trim() || undefined);
    setReason('');
  };

  const handleClose = () => {
    setReason('');
    onCancel();
  };

  return (
    <Modal
      open={open}
      onCancel={handleClose}
      onOk={handleOk}
      confirmLoading={loading}
      okText={confirmLabel}
      okButtonProps={{
        danger,
        disabled: requireReason && !reason.trim(),
      }}
      destroyOnHidden
      title={
        <div className="flex items-center gap-2.5">
          {danger && <AlertTriangle size={18} className="text-red-500 shrink-0" />}
          <span>{title}</span>
        </div>
      }
    >
      <div className="space-y-3 pt-1">
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{description}</p>
        {requireReason && (
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Audit Reason {requireReason ? '*' : ''}
            </label>
            <Input.TextArea
              rows={3}
              value={reason}
              onChange={e => setReason(e.target.value)}
              placeholder={reasonPlaceholder}
            />
          </div>
        )}
      </div>
    </Modal>
  );
};
