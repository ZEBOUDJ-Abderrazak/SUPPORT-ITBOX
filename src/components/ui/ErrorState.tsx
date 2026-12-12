import React from 'react';
import { Button } from 'antd';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Unable to load section',
  message = 'The requested telemetry or records could not be retrieved. Verify permissions or try again.',
  onRetry,
}) => {
  return (
    <div
      role="alert"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30"
    >
      <div className="flex items-start gap-3">
        <AlertCircle size={18} className="text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
        <div>
          <div className="text-sm font-semibold text-red-900 dark:text-red-200">{title}</div>
          <div className="text-xs text-red-700 dark:text-red-300/90 mt-0.5">{message}</div>
        </div>
      </div>
      {onRetry && (
        <Button size="small" icon={<RefreshCw size={13} />} onClick={onRetry} className="shrink-0">
          Retry
        </Button>
      )}
    </div>
  );
};
