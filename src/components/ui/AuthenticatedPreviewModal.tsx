import { useEffect, useState } from 'react';
import { Modal, Spin, Button, Alert } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import { downloadAuthenticatedFile, fetchAuthenticatedBlobUrl } from '../../utils/authenticatedFile';

interface AuthenticatedPreviewModalProps {
  open: boolean;
  filePath: string | null;
  fileName?: string;
  onClose: () => void;
}

export function AuthenticatedPreviewModal({
  open,
  filePath,
  fileName,
  onClose,
}: AuthenticatedPreviewModalProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    if (!open || !filePath) {
      setBlobUrl(null);
      setMimeType('');
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    fetchAuthenticatedBlobUrl(filePath)
      .then(({ blobUrl: url, mimeType: mime }) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setBlobUrl(url);
        setMimeType(mime);
      })
      .catch((err: any) => {
        if (!active) return;
        setError(err?.response?.data?.error || 'Failed to load protected file.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [open, filePath]);

  const isImage = mimeType.startsWith('image/');
  const isPdf = mimeType === 'application/pdf';

  return (
    <Modal
      open={open}
      title={fileName || 'Attachment Preview'}
      onCancel={onClose}
      width={720}
      destroyOnHidden
      footer={[
        <Button key="close" onClick={onClose}>
          Close
        </Button>,
        filePath ? (
          <Button
            key="download"
            type="primary"
            icon={<DownloadOutlined />}
            onClick={() => downloadAuthenticatedFile(filePath, fileName)}
            style={{ background: '#2563eb', borderColor: '#2563eb' }}
          >
            Download
          </Button>
        ) : null,
      ]}
    >
      {loading ? (
        <div style={{ padding: '48px 0', textAlign: 'center' }}>
          <Spin />
          <div style={{ marginTop: 12, color: '#64748b', fontSize: 13 }}>Loading authorized file...</div>
        </div>
      ) : error ? (
        <Alert type="error" showIcon message="Access Error" description={error} />
      ) : blobUrl && isImage ? (
        <div style={{ textAlign: 'center' }}>
          <img
            src={blobUrl}
            alt={fileName || 'Attachment preview'}
            style={{ maxWidth: '100%', maxHeight: 480, borderRadius: 8, border: '1px solid #e2e8f0' }}
          />
        </div>
      ) : blobUrl && isPdf ? (
        <iframe
          src={blobUrl}
          title={fileName || 'PDF Preview'}
          style={{ width: '100%', height: 500, border: '1px solid #e2e8f0', borderRadius: 8 }}
        />
      ) : (
        <div style={{ padding: '32px 0', textAlign: 'center', color: '#475569' }}>
          Inline preview is unavailable for this file type. Use the Download button below.
        </div>
      )}
    </Modal>
  );
}
