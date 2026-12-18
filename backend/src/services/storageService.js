const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const FileType = require('file-type');
const config = require('../config');
const { HttpError } = require('../middleware/errorHandler');

const uploadDir = config.storage.uploadDir;
fs.mkdirSync(uploadDir, { recursive: true });

// Detected (magic-byte) type -> stored extension. The client-supplied name/MIME is never trusted.
const ALLOWED = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

class StorageService {
  /** Validates by content and returns the detected MIME type. */
  async validateFile(file) {
    if (!file || !file.buffer || !file.buffer.length) throw new HttpError(400, 'No image file uploaded.');
    if (file.size > config.storage.maxFileBytes) {
      throw new HttpError(400, `File exceeds the ${config.storage.maxFileBytes / (1024 * 1024)}MB limit.`);
    }
    const detected = await FileType.fromBuffer(file.buffer);
    if (!detected || !ALLOWED[detected.mime]) {
      throw new HttpError(400, 'Unsupported file. Upload a JPEG, PNG or WebP image.');
    }
    return detected.mime;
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
