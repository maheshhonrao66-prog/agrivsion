const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const config = require('../config');

// Ensure local uploads directory exists
const uploadDir = config.storage.uploadDir;
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Allowed MIME types for agricultural imagery
const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp'
];
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB limit

class StorageService {
  constructor() {
    this.isMinioReady = false;
    // We can also initialize AWS S3 client if MinIO is running
  }

  validateFile(file) {
    if (!file) {
      throw new Error('No image file uploaded');
    }
    if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      throw new Error(`Invalid file type ${file.mimetype}. Only JPEG, PNG, and WebP images are supported.`);
    }
    if (file.size > MAX_FILE_SIZE) {
      throw new Error(`File size exceeds 10MB limit (uploaded: ${(file.size / (1024 * 1024)).toFixed(2)}MB)`);
    }
    return true;
  }

  async saveFile(file, category = 'scans') {
    this.validateFile(file);

    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    const filename = `${category}-${Date.now()}-${uuidv4()}${ext}`;
    const targetPath = path.join(uploadDir, filename);

    // Write file buffer to storage
    await fs.promises.writeFile(targetPath, file.buffer);

    // Return public relative or absolute URL
    const fileUrl = `/uploads/${filename}`;
    return {
      filename,
      filepath: targetPath,
      url: fileUrl,
      size: file.size,
      mimetype: file.mimetype,
    };
  }

  async getFileStream(filename) {
    const targetPath = path.join(uploadDir, filename);
    if (!fs.existsSync(targetPath)) {
      throw new Error('File not found');
    }
    return fs.createReadStream(targetPath);
  }

  async deleteFile(filename) {
    const targetPath = path.join(uploadDir, filename);
    if (fs.existsSync(targetPath)) {
      await fs.promises.unlink(targetPath);
      return true;
    }
    return false;
  }
}

module.exports = new StorageService();
