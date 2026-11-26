import express from 'express';
import multer from 'multer';
import crypto from 'crypto';
import { verifyToken } from '../utils/verifyUser.js';
import { errorHandler } from '../utils/error.js';
import { uploadLimiter } from '../middlewares/rateLimiter.js';
import { saveUpload } from '../services/storage.service.js';

const router = express.Router();

// Cloud Run rejects request bodies over 32 MB, so the default stays below that.
const MAX_MB = Number(process.env.UPLOAD_MAX_MB) || 30;

const startsWith = (buf, bytes, offset = 0) => bytes.every((b, i) => buf[offset + i] === b);
const ascii = (buf, start, end) => buf.subarray(start, end).toString('latin1');

// The real file type comes from the file's first bytes, never from the name the browser sent.
export const detectMediaType = (buf) => {
  if (!buf || buf.length < 12) return null;
  if (startsWith(buf, [0xff, 0xd8, 0xff])) return { ext: '.jpg', mime: 'image/jpeg', kind: 'image' };
  if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { ext: '.png', mime: 'image/png', kind: 'image' };
  if (ascii(buf, 0, 4) === 'RIFF' && ascii(buf, 8, 12) === 'WEBP') return { ext: '.webp', mime: 'image/webp', kind: 'image' };
  if (startsWith(buf, [0x1a, 0x45, 0xdf, 0xa3])) return { ext: '.webm', mime: 'video/webm', kind: 'video' };
  if (ascii(buf, 4, 8) === 'ftyp') {
    const brand = ascii(buf, 8, 12);
    if (brand === 'avif' || brand === 'avis') return { ext: '.avif', mime: 'image/avif', kind: 'image' };
    if (['heic', 'heix', 'mif1', 'msf1', 'heis', 'hevc'].includes(brand)) return null;
    if (brand === 'qt  ') return { ext: '.mov', mime: 'video/quicktime', kind: 'video' };
    return { ext: '.mp4', mime: 'video/mp4', kind: 'video' };
  }
  return null;
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_MB * 1024 * 1024, files: 5 },
});

const storeFile = async (file, allowedKinds) => {
  const type = detectMediaType(file.buffer);
  if (!type || !allowedKinds.includes(type.kind)) {
    throw errorHandler(
      400,
      allowedKinds.includes('video')
        ? 'Unsupported file. Use JPG, PNG, WEBP or AVIF photos, or MP4, WEBM or MOV videos.'
        : 'Unsupported file. Use JPG, PNG, WEBP or AVIF photos.'
    );
  }
  const filename = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${type.ext}`;
  const url = await saveUpload({ buffer: file.buffer, filename, contentType: type.mime });
  return { url, type: type.kind, filename, sizeBytes: file.size };
};

// POST /api/upload - Single File Upload (Image or Video)
router.post('/', verifyToken, uploadLimiter, upload.single('media'), async (req, res, next) => {
  try {
    if (!req.file) {
      return next(errorHandler(400, 'Please select an image or video to upload.'));
    }
    res.status(200).json({ success: true, ...(await storeFile(req.file, ['image', 'video'])) });
  } catch (err) {
    next(err);
  }
});

// POST /api/upload/multiple - Multiple photos for community gallery
router.post('/multiple', verifyToken, uploadLimiter, upload.array('photos', 5), async (req, res, next) => {
  try {
    if (!req.files || req.files.length === 0) {
      return next(errorHandler(400, 'Please select at least one photo.'));
    }
    const stored = [];
    for (const file of req.files) stored.push(await storeFile(file, ['image']));
    const urls = stored.map((s) => s.url);
    res.status(200).json({ success: true, urls, count: urls.length });
  } catch (err) {
    next(err);
  }
});

export default router;
