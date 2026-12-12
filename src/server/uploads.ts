import crypto from 'crypto';
import fs from 'fs';
import multer from 'multer';
import path from 'path';

export const UPLOADS_BASE_DIR = path.resolve(process.cwd(), 'uploads', 'payments');

export function ensureUploadDir() {
  if (!fs.existsSync(UPLOADS_BASE_DIR)) {
    fs.mkdirSync(UPLOADS_BASE_DIR, { recursive: true });
  }
}

const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureUploadDir();
    cb(null, UPLOADS_BASE_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = ALLOWED_MIME_EXT[file.mimetype] || '.png';
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

export const paymentScreenshotUpload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_EXT[file.mimetype]) {
      cb(new Error('Only PNG, JPEG, or WebP payment screenshots are allowed.'));
      return;
    }
    cb(null, true);
  },
});

export function resolveConfinedScreenshotPath(filename: string): string | null {
  if (!filename || path.basename(filename) !== filename) {
    return null;
  }
  const resolved = path.resolve(UPLOADS_BASE_DIR, filename);
  if (!resolved.startsWith(UPLOADS_BASE_DIR + path.sep)) {
    return null;
  }
  return resolved;
}
