import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import express from 'express';
import { Storage } from '@google-cloud/storage';
import { errorHandler } from '../utils/error.js';
import { logger } from '../utils/logger.js';

const UPLOAD_PREFIX = 'uploads';
export const uploadDir = path.resolve(UPLOAD_PREFIX);

const bucketName = process.env.GCS_BUCKET;
// Uses the Cloud Run service account automatically (Application Default Credentials).
const bucket = bucketName ? new Storage().bucket(bucketName) : null;
const publicBase = (process.env.MEDIA_BASE_URL || `https://storage.googleapis.com/${bucketName}`).replace(/\/+$/, '');

// CLOUDINARY_URL format: cloudinary://<api_key>:<api_secret>@<cloud_name>
const parseCloudinaryUrl = (value) => {
  const u = new URL(value);
  return { cloud: u.hostname, key: decodeURIComponent(u.username), secret: decodeURIComponent(u.password) };
};
const cloudinary = !bucket && process.env.CLOUDINARY_URL ? parseCloudinaryUrl(process.env.CLOUDINARY_URL) : null;
const VIDEO_EXT = /\.(mp4|webm|mov)$/i;
const cloudinaryMediaUrl = (name) =>
  `https://res.cloudinary.com/${cloudinary.cloud}/${VIDEO_EXT.test(name) ? 'video' : 'image'}/upload/${UPLOAD_PREFIX}/${encodeURIComponent(name)}`;

const saveToCloudinary = async ({ buffer, filename, contentType }) => {
  const publicId = `${UPLOAD_PREFIX}/${path.parse(filename).name}`;
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = crypto
    .createHash('sha1')
    .update(`public_id=${publicId}&timestamp=${timestamp}${cloudinary.secret}`)
    .digest('hex');
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: contentType }), filename);
  form.append('api_key', cloudinary.key);
  form.append('timestamp', String(timestamp));
  form.append('public_id', publicId);
  form.append('signature', signature);
  const kind = contentType.startsWith('video/') ? 'video' : 'image';
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudinary.cloud}/${kind}/upload`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    const message = (await res.json().catch(() => ({}))).error?.message || `HTTP ${res.status}`;
    logger.error(`Cloudinary upload failed: ${message}`);
    // 400 is about the file itself (e.g. over the plan's size limit); anything else is our config.
    throw errorHandler(res.status === 400 ? 400 : 502, res.status === 400 ? message : 'Upload failed. Please try again later.');
  }
};

export const storageDriver = bucket ? 'gcs' : cloudinary ? 'cloudinary' : 'local';

// Stored URLs are always `/uploads/<name>` so data stays valid if the storage backend changes.
export const saveUpload = async ({ buffer, filename, contentType }) => {
  if (bucket) {
    await bucket.file(`${UPLOAD_PREFIX}/${filename}`).save(buffer, {
      resumable: false,
      contentType,
      metadata: { cacheControl: 'public, max-age=31536000, immutable' },
    });
  } else if (cloudinary) {
    await saveToCloudinary({ buffer, filename, contentType });
  } else {
    await fs.mkdir(uploadDir, { recursive: true });
    await fs.writeFile(path.join(uploadDir, filename), buffer);
  }
  return `/${UPLOAD_PREFIX}/${filename}`;
};

const SAFE_NAME = /^[A-Za-z0-9._-]+$/;

// Link-preview crawlers get the direct media URL instead of following a redirect.
export const publicMediaUrl = (url) => {
  if (!url?.startsWith(`/${UPLOAD_PREFIX}/`)) return url;
  if (bucket) return `${publicBase}${url}`;
  if (cloudinary) return cloudinaryMediaUrl(url.slice(UPLOAD_PREFIX.length + 2));
  return url;
};

export const serveUploads = () => {
  if (!bucket && !cloudinary) {
    return express.static(uploadDir, { maxAge: '30d', immutable: true, index: false });
  }
  const router = express.Router();
  router.get('/:name', (req, res) => {
    if (!SAFE_NAME.test(req.params.name)) return res.status(404).end();
    res.set('Cache-Control', 'public, max-age=86400');
    res.redirect(
      302,
      cloudinary
        ? cloudinaryMediaUrl(req.params.name)
        : `${publicBase}/${UPLOAD_PREFIX}/${encodeURIComponent(req.params.name)}`
    );
  });
  return router;
};
