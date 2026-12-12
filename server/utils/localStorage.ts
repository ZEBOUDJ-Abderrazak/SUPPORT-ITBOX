import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export function getUploadDir(): string {
  return path.resolve(process.env.LOCAL_STORAGE_PATH || path.join(process.cwd(), 'uploads'));
}

export function getBackupDir(): string {
  return path.resolve(process.env.LOCAL_BACKUP_PATH || path.join(process.cwd(), 'backups'));
}

export function ensureLocalDirectories(): { uploadDir: string; backupDir: string } {
  const uploadDir = getUploadDir();
  const backupDir = getBackupDir();
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }
  return { uploadDir, backupDir };
}

ensureLocalDirectories();

export const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/zip',
]);

export const BLOCKED_EXTENSIONS = new Set([
  '.html', '.htm', '.js', '.mjs', '.cjs', '.svg', '.exe', '.bat', '.cmd', '.sh', '.ps1', '.php', '.jsp',
]);

export function validateUploadFile(file: Express.Multer.File): { valid: boolean; reason?: string } {
  if (!file) return { valid: false, reason: 'No file provided' };
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (BLOCKED_EXTENSIONS.has(ext)) {
    return { valid: false, reason: `Unsafe file extension '${ext}' is prohibited` };
  }
  if (file.mimetype && !ALLOWED_UPLOAD_MIME_TYPES.has(file.mimetype) && !file.mimetype.startsWith('image/')) {
    return { valid: false, reason: `Unsupported file type '${file.mimetype}'` };
  }
  if (file.mimetype === 'image/svg+xml') {
    return { valid: false, reason: 'SVG uploads are prohibited for XSS safety' };
  }
  if (file.size > 10 * 1024 * 1024) {
    return { valid: false, reason: 'File exceeds maximum allowed size of 10MB' };
  }
  return { valid: true };
}

export function resolveSafeUploadPath(key: string): string {
  const uploadDir = getUploadDir();
  const safeName = path.basename(key).replace(/[^a-zA-Z0-9._-]/g, '_');
  const resolved = path.resolve(uploadDir, safeName);
  if (!resolved.startsWith(uploadDir + path.sep)) {
    throw new Error('Invalid local storage path: path traversal detected');
  }
  return resolved;
}

export function resolveSafeBackupPath(fileName: string): string {
  const backupDir = getBackupDir();
  const safeName = path.basename(fileName).replace(/[^a-zA-Z0-9._-]/g, '_');
  const resolved = path.resolve(backupDir, safeName);
  if (!resolved.startsWith(backupDir + path.sep)) {
    throw new Error('Invalid backup path: path traversal detected');
  }
  return resolved;
}

export const saveLocalFile = async (
  file: Express.Multer.File,
  _ticketId: number,
  customName?: string
): Promise<string> => {
  const check = validateUploadFile(file);
  if (!check.valid) {
    throw new Error(check.reason || 'Invalid upload');
  }
  ensureLocalDirectories();
  const baseOriginal = path.basename(file.originalname || 'attachment').replace(/[^a-zA-Z0-9._-]/g, '_');
  const rawName = customName
    ? path.basename(customName).replace(/[^a-zA-Z0-9._-]/g, '_')
    : `${crypto.randomUUID()}-${baseOriginal}`;
  const filePath = resolveSafeUploadPath(rawName);

  fs.writeFileSync(filePath, file.buffer);
  return path.basename(filePath);
};

export interface UploadOwnershipMetadata {
  uploadedBy: string;
  organizationId: string | null;
  departmentId: string | null;
  uploadedAt: string;
}

const uploadMetadataRegistry = new Map<string, UploadOwnershipMetadata>();

export function registerUploadMetadata(filename: string, meta: Omit<UploadOwnershipMetadata, 'uploadedAt'>): void {
  const safeKey = path.basename(filename);
  uploadMetadataRegistry.set(safeKey, {
    ...meta,
    uploadedAt: new Date().toISOString(),
  });
}

export function getUploadMetadata(filename: string): UploadOwnershipMetadata | undefined {
  return uploadMetadataRegistry.get(path.basename(filename));
}

export const getLocalFileUrl = async (key: string): Promise<string> => {
  const safeKey = path.basename(key);
  return `/uploads/${safeKey}`;
};

export interface LocalStorageProbe {
  uploadDir: string;
  backupDir: string;
  uploadsWritable: boolean;
  backupsWritable: boolean;
  uploadFileCount: number;
  uploadBytesUsed: number;
  backupFileCount: number;
  backupBytesUsed: number;
  diskTotalBytes: number;
  diskFreeBytes: number;
  diskUsedBytes: number;
  diskUsagePercent: number;
  error?: string;
}

function measureDir(dirPath: string): { count: number; bytes: number } {
  if (!fs.existsSync(dirPath)) return { count: 0, bytes: 0 };
  let count = 0;
  let bytes = 0;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    if (entry.isFile()) {
      count += 1;
      try {
        bytes += fs.statSync(full).size;
      } catch {
        // skip unreadable stat
      }
    }
  }
  return { count, bytes };
}

function testWriteProbe(dirPath: string): boolean {
  const probeFile = path.join(dirPath, `.health-probe-${process.pid}-${Date.now()}.tmp`);
  try {
    fs.writeFileSync(probeFile, 'ok');
    const content = fs.readFileSync(probeFile, 'utf8');
    fs.unlinkSync(probeFile);
    return content === 'ok';
  } catch {
    try {
      if (fs.existsSync(probeFile)) fs.unlinkSync(probeFile);
    } catch {
      // ignore cleanup error
    }
    return false;
  }
}

export function getLocalStorageHealth(): LocalStorageProbe {
  const { uploadDir, backupDir } = ensureLocalDirectories();
  const uploadsWritable = testWriteProbe(uploadDir);
  const backupsWritable = testWriteProbe(backupDir);
  const uploadStats = measureDir(uploadDir);
  const backupStats = measureDir(backupDir);

  let diskTotalBytes = 0;
  let diskFreeBytes = 0;
  let diskUsedBytes = 0;
  let diskUsagePercent = 0;
  let error: string | undefined;

  try {
    if (typeof fs.statfsSync === 'function') {
      const statfs = fs.statfsSync(backupDir);
      const bsize = Number(statfs.bsize || 4096);
      const blocks = Number(statfs.blocks || 0);
      const bavail = Number(statfs.bavail ?? statfs.bfree ?? 0);
      diskTotalBytes = blocks * bsize;
      diskFreeBytes = bavail * bsize;
      diskUsedBytes = Math.max(0, diskTotalBytes - diskFreeBytes);
      diskUsagePercent = diskTotalBytes > 0 ? Math.round((diskUsedBytes / diskTotalBytes) * 1000) / 10 : 0;
    }
  } catch (err: any) {
    error = err?.message || 'Unable to inspect filesystem capacity';
  }

  return {
    uploadDir,
    backupDir,
    uploadsWritable,
    backupsWritable,
    uploadFileCount: uploadStats.count,
    uploadBytesUsed: uploadStats.bytes,
    backupFileCount: backupStats.count,
    backupBytesUsed: backupStats.bytes,
    diskTotalBytes,
    diskFreeBytes,
    diskUsedBytes,
    diskUsagePercent,
    error,
  };
}
