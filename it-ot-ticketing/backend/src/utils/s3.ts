import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const UPLOAD_DIR = path.join(__dirname, '../../uploads');

// Ensure uploads directory exists
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

export const uploadToS3 = async (file: Express.Multer.File, ticketId: number, customName?: string) => {
  const fileName = customName ? customName : `${crypto.randomUUID()}-${file.originalname}`;
  // We save files directly in uploads directory
  const filePath = path.join(UPLOAD_DIR, fileName);
  fs.writeFileSync(filePath, file.buffer);
  
  // Return the filename as the "key" or "s3Path"
  return fileName;
};

export const getDownloadUrl = async (key: string) => {
  // We'll serve files statically from the backend
  return `${process.env.VITE_API_URL || 'http://localhost:5000'}/uploads/${key}`;
};
