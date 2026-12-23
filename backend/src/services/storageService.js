const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const config = require('../config');
const { HttpError } = require('../middleware/errorHandler');

const uploadDir = config.storage.uploadDir;
fs.mkdirSync(uploadDir, { recursive: true });

// Detected (magic-byte) type -> stored extension. The client-supplied name/MIME is never trusted.
const ALLOWED = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

/**
 * Image type from the file's first bytes (signatures from the JPEG, PNG and WebP specs).
 * Only these three are accepted, so no general-purpose parser runs on uploads.
 */
function sniffImageType(buf) {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

class StorageService {
  /** Validates by content and returns the detected MIME type. */
  async validateFile(file) {
    if (!file || !file.buffer || !file.buffer.length) throw new HttpError(400, 'No image file uploaded.');
    if (file.size > config.storage.maxFileBytes) {
      throw new HttpError(400, `File exceeds the ${config.storage.maxFileBytes / (1024 * 1024)}MB limit.`);
    }
    const mime = sniffImageType(file.buffer);
    if (!mime) {
      throw new HttpError(400, 'Unsupported file. Upload a JPEG, PNG or WebP image.');
    }
    return mime;
  }

  async saveFile(file, category = 'scans') {
    const mime = await this.validateFile(file);
    const safeCategory = String(category).replace(/[^a-z0-9_-]/gi, '') || 'scans';
    const filename = `${safeCategory}-${Date.now()}-${uuidv4()}${ALLOWED[mime]}`;
    const targetPath = path.join(uploadDir, filename);
    await fs.promises.writeFile(targetPath, file.buffer);
    file.mimetype = mime; // use the detected type downstream
    return { filename, filepath: targetPath, url: `/uploads/${filename}`, size: file.size, mimetype: mime };
  }
}

module.exports = new StorageService();
