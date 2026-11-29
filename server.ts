import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import express from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import multer from 'multer';

const PORT = 3000;
const OWNER_EMAIL = 'abduljembe@gmail.com';
const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'apks');
const MAX_APK_BYTES = 500 * 1024 * 1024; // 500 MB

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseProjectConfig(): FirebaseAppletConfig {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  return JSON.parse(raw) as FirebaseAppletConfig;
}

const firebaseConfig = loadFirebaseProjectConfig();
const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

interface AuthenticatedRequest extends Request {
  adminUid?: string;
  adminEmail?: string;
}

async function requireHavenAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing bearer authentication token.' });
      return;
    }

    const idToken = authHeader.slice('Bearer '.length).trim();
    if (!idToken) {
      res.status(401).json({ error: 'Empty authentication token.' });
      return;
    }

    const decoded = await adminAuth.verifyIdToken(idToken);
    const tokenEmail = (decoded.email ?? '').toLowerCase();
    if (tokenEmail !== OWNER_EMAIL.toLowerCase() || decoded.email_verified !== true) {
      res.status(403).json({
        error: `Only the verified Haven developer account (${OWNER_EMAIL}) can upload or manage APK files.`,
      });
      return;
    }

    req.adminUid = decoded.uid;
    req.adminEmail = decoded.email;
    next();
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Invalid token';
    console.error('Token verification failed:', detail);
    res.status(401).json({ error: `Authentication check failed: ${detail}` });
  }
}

function sanitizeApkBaseName(originalName: string): string {
  const base = path.basename(originalName, path.extname(originalName));
  const cleaned = base.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  const safeBase = (cleaned || 'haven-app').slice(0, 80);
  return `${safeBase}.apk`;
}

function computeFileSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', (err) => reject(err));
  });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, _file, cb) => {
    const uniqueId = `haven_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.apk`;
    cb(null, uniqueId);
  },
});

const uploadApk = multer({
  storage,
  limits: {
    fileSize: MAX_APK_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext !== '.apk') {
      cb(new Error('Only .apk Android package files are allowed.'));
      return;
    }
    cb(null, true);
  },
});

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'haven-release-hub' });
  });

  const chunkUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 16 * 1024 * 1024, files: 1 },
  });

  app.post(
    '/api/apks/upload-chunk',
    requireHavenAdmin,
    (req: Request, res: Response, next: NextFunction) => {
      chunkUpload.single('chunk')(req, res, (err: unknown) => {
        if (err) {
          const message = err instanceof Error ? err.message : 'Chunk upload failed.';
          res.status(400).json({ error: message });
          return;
        }
        next();
      });
    },
    async (req: Request, res: Response) => {
      const file = req.file;
      const uploadId = String(req.body?.uploadId ?? '');
      const chunkIndex = Number.parseInt(String(req.body?.chunkIndex ?? '-1'), 10);
      const totalChunks = Number.parseInt(String(req.body?.totalChunks ?? '0'), 10);
      const originalName = String(req.body?.originalName ?? 'haven.apk');

      if (!file) {
        res.status(400).json({ error: 'Missing APK chunk data.' });
        return;
      }
      if (!/^[a-zA-Z0-9_-]{8,64}$/.test(uploadId)) {
        res.status(400).json({ error: 'Invalid upload session ID.' });
        return;
      }
      if (
        !Number.isInteger(chunkIndex) ||
        !Number.isInteger(totalChunks) ||
        chunkIndex < 0 ||
        totalChunks < 1 ||
        chunkIndex >= totalChunks ||
        totalChunks > 500
      ) {
        res.status(400).json({ error: 'Invalid chunk index or total count.' });
        return;
      }
      if (path.extname(originalName).toLowerCase() !== '.apk') {
        res.status(400).json({ error: 'Only .apk Android package files are allowed.' });
        return;
      }

      const partPath = path.join(UPLOAD_DIR, `${uploadId}.part`);
      try {
        if (chunkIndex === 0) {
          await fs.promises.writeFile(partPath, file.buffer);
        } else {
          if (!fs.existsSync(partPath)) {
            res.status(400).json({ error: 'Upload session expired or missing initial chunk.' });
            return;
          }
          const stat = await fs.promises.stat(partPath);
          if (stat.size + file.buffer.length > MAX_APK_BYTES) {
            await fs.promises.unlink(partPath);
            res.status(413).json({ error: 'APK exceeds maximum 500 MB limit.' });
            return;
          }
          await fs.promises.appendFile(partPath, file.buffer);
        }

        if (chunkIndex < totalChunks - 1) {
          res.status(200).json({ received: chunkIndex + 1, totalChunks });
          return;
        }

        const fileId = `haven_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.apk`;
        const finalPath = path.join(UPLOAD_DIR, fileId);
        await fs.promises.rename(partPath, finalPath);

        const finalStat = await fs.promises.stat(finalPath);
        const sha256 = await computeFileSha256(finalPath);
        const cleanFileName = sanitizeApkBaseName(originalName);
        const downloadUrl = `/api/apks/${encodeURIComponent(fileId)}/${encodeURIComponent(cleanFileName)}`;

        res.status(201).json({
          fileId,
          fileName: cleanFileName,
          sizeBytes: finalStat.size,
          sha256,
          downloadUrl,
        });
      } catch (error) {
        console.error('Chunked APK upload error:', error);
        if (fs.existsSync(partPath)) {
          fs.unlinkSync(partPath);
        }
        res.status(500).json({ error: 'Failed to assemble uploaded APK.' });
      }
    },
  );

  app.post(
    '/api/apks/upload',
    requireHavenAdmin,
    (req: Request, res: Response, next: NextFunction) => {
      uploadApk.single('apk')(req, res, (err: unknown) => {
        if (err) {
          const message = err instanceof Error ? err.message : 'APK upload failed.';
          res.status(400).json({ error: message });
          return;
        }
        next();
      });
    },
    async (req: Request, res: Response) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No .apk file was provided.' });
        return;
      }

      try {
        const sha256 = await computeFileSha256(file.path);
        const cleanFileName = sanitizeApkBaseName(file.originalname);
        const fileId = path.basename(file.filename);
        const downloadUrl = `/api/apks/${encodeURIComponent(fileId)}/${encodeURIComponent(cleanFileName)}`;

        res.status(201).json({
          fileId,
          fileName: cleanFileName,
          sizeBytes: file.size,
          sha256,
          downloadUrl,
        });
      } catch (error) {
        console.error('APK processing error:', error);
        if (fs.existsSync(file.path)) {
          fs.unlinkSync(file.path);
        }
        res.status(500).json({ error: 'Failed to process uploaded APK.' });
      }
    },
  );

  app.get('/api/apks/:fileId/:fileName', (req: Request, res: Response) => {
    const rawFileId = req.params.fileId ?? '';
    const rawFileName = req.params.fileName ?? 'haven.apk';

    if (!/^[a-zA-Z0-9._-]+$/.test(rawFileId) || !rawFileId.endsWith('.apk')) {
      res.status(400).json({ error: 'Invalid APK file identifier.' });
      return;
    }

    const safeFileId = path.basename(rawFileId);
    const targetPath = path.join(UPLOAD_DIR, safeFileId);
    if (!targetPath.startsWith(UPLOAD_DIR) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'APK build file not found on server.' });
      return;
    }

    const downloadName = sanitizeApkBaseName(rawFileName);
    const stat = fs.statSync(targetPath);
    const totalSize = stat.size;
    const rangeHeader = req.headers.range;

    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
    res.setHeader('Cache-Control', 'no-store');

    if (rangeHeader) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader.trim());
      if (!match) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
        return;
      }

      const start = Number.parseInt(match[1], 10);
      const requestedEnd = match[2] ? Number.parseInt(match[2], 10) : totalSize - 1;
      const end = Math.min(requestedEnd, totalSize - 1);

      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= totalSize) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
        return;
      }

      const chunkLength = end - start + 1;
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
      res.setHeader('Content-Length', String(chunkLength));

      const readStream = fs.createReadStream(targetPath, { start, end });
      readStream.on('error', (err) => {
        console.error('APK range stream error:', err);
        if (!res.headersSent) {
          res.status(500).json({ error: 'Failed to stream APK chunk.' });
        }
      });
      readStream.pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(totalSize));
    const readStream = fs.createReadStream(targetPath);
    readStream.on('error', (err) => {
      console.error('APK stream error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Failed to stream APK file.' });
      }
    });
    readStream.pipe(res);
  });

  app.delete('/api/apks/:fileId', requireHavenAdmin, (req: Request, res: Response) => {
    const rawFileId = req.params.fileId ?? '';
    if (!/^[a-zA-Z0-9._-]+$/.test(rawFileId) || !rawFileId.endsWith('.apk')) {
      res.status(400).json({ error: 'Invalid APK file identifier.' });
      return;
    }

    const safeFileId = path.basename(rawFileId);
    const targetPath = path.join(UPLOAD_DIR, safeFileId);
    if (targetPath.startsWith(UPLOAD_DIR) && fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
    res.json({ deleted: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Haven server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Haven server:', err);
  process.exit(1);
});
