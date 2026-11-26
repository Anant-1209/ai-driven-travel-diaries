import fs from 'fs/promises';
import path from 'path';
import express from 'express';
import { Storage } from '@google-cloud/storage';

const UPLOAD_PREFIX = 'uploads';
export const uploadDir = path.resolve(UPLOAD_PREFIX);

const bucketName = process.env.GCS_BUCKET;
// Uses the Cloud Run service account automatically (Application Default Credentials).
const bucket = bucketName ? new Storage().bucket(bucketName) : null;
const publicBase = (process.env.MEDIA_BASE_URL || `https://storage.googleapis.com/${bucketName}`).replace(/\/+$/, '');

export const storageDriver = bucket ? 'gcs' : 'local';

// Stored URLs are always `/uploads/<name>` so data stays valid if the storage backend changes.
export const saveUpload = async ({ buffer, filename, contentType }) => {
  if (bucket) {
    await bucket.file(`${UPLOAD_PREFIX}/${filename}`).save(buffer, {
      resumable: false,
      contentType,
      metadata: { cacheControl: 'public, max-age=31536000, immutable' },
    });
  } else {
    await fs.mkdir(uploadDir, { recursive: true });
    await fs.writeFile(path.join(uploadDir, filename), buffer);
  }
  return `/${UPLOAD_PREFIX}/${filename}`;
};

const SAFE_NAME = /^[A-Za-z0-9._-]+$/;

// Link-preview crawlers get the direct media URL instead of following a redirect.
export const publicMediaUrl = (url) =>
  bucket && url?.startsWith(`/${UPLOAD_PREFIX}/`) ? `${publicBase}${url}` : url;

export const serveUploads = () => {
  if (!bucket) {
    return express.static(uploadDir, { maxAge: '30d', immutable: true, index: false });
  }
  const router = express.Router();
  router.get('/:name', (req, res) => {
    if (!SAFE_NAME.test(req.params.name)) return res.status(404).end();
    res.set('Cache-Control', 'public, max-age=86400');
    res.redirect(302, `${publicBase}/${UPLOAD_PREFIX}/${encodeURIComponent(req.params.name)}`);
  });
  return router;
};
