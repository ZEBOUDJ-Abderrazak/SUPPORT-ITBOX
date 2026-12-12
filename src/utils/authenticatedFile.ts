import { message } from 'antd';
import api from '../services/api';

/**
 * Normalizes an attachment or upload proof path into a safe API/relative URL.
 */
export function resolveUploadUrl(pathOrUrl: string): string {
  if (!pathOrUrl) return '';
  if (/^https?:\/\//i.test(pathOrUrl) || pathOrUrl.startsWith('blob:') || pathOrUrl.startsWith('data:')) {
    return pathOrUrl;
  }
  const clean = pathOrUrl.replace(/^\/+/, '');
  if (clean.startsWith('api/uploads/')) return `/${clean}`;
  if (clean.startsWith('uploads/')) return `/${clean}`;
  return `/uploads/${clean}`;
}

/**
 * Fetches a protected file from /uploads/:filename via Axios (with Bearer token)
 * and returns a temporary object URL. Caller should revoke with URL.revokeObjectURL().
 */
export async function fetchAuthenticatedBlobUrl(pathOrUrl: string): Promise<{ blobUrl: string; mimeType: string }> {
  const normalized = resolveUploadUrl(pathOrUrl);
  // api.baseURL is '/api', so strip '/api' prefix if present or request '/uploads/...' against root
  const requestUrl = normalized.startsWith('/api/')
    ? normalized.slice(4)
    : normalized.startsWith('/uploads/')
      ? normalized
      : `/uploads/${normalized}`;

  const response = await api.get(requestUrl, {
    baseURL: '',
    responseType: 'blob',
  });
  const mimeType = response.headers?.['content-type'] || response.data?.type || 'application/octet-stream';
  const blobUrl = URL.createObjectURL(response.data);
  return { blobUrl, mimeType };
}

/**
 * Downloads a protected upload using an authenticated fetch and temporary <a download>.
 */
export async function downloadAuthenticatedFile(pathOrUrl: string, fileName?: string): Promise<void> {
  try {
    const { blobUrl } = await fetchAuthenticatedBlobUrl(pathOrUrl);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = fileName || pathOrUrl.split('/').pop() || 'attachment';
    link.setAttribute('aria-hidden', 'true');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
  } catch (err: any) {
    message.error(err?.response?.data?.error || 'Unable to download file');
  }
}
