'use strict';

const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { hashPassword, verifyPassword } = require('./lib/auth');
const {
  ROOT_DIR,
  SITE_DATA_PATH,
  GALLERY_PATH,
  ADMIN_CONFIG_PATH,
  UPLOADS_DIR,
  readJson,
  writeJson,
  ensureAdminConfig
} = require('./lib/data-store');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.txt': 'text/plain; charset=utf-8'
};

const ALLOWED_STATIC_FILES = new Set([
  '/index.html',
  '/admin.html',
  '/robots.txt'
]);

const ALLOWED_STATIC_PREFIXES = [
  '/css/',
  '/js/',
  '/data/',
  '/assets/',
  '/uploads/'
];

const DATA_URI_EXT = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/svg+xml': 'svg'
};

const MAX_BODY_BYTES = 12 * 1024 * 1024;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders
  });
  res.end(body);
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) cookies[key] = decodeURIComponent(val);
  }
  return cookies;
}

function readJsonBody(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        const err = new Error('Payload too large');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (!chunks.length) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        const err = new Error('Invalid JSON payload');
        err.statusCode = 400;
        reject(err);
      }
    });

    req.on('error', reject);
  });
}

function isStaticPathAllowed(urlPath) {
  if (ALLOWED_STATIC_FILES.has(urlPath)) return true;
  return ALLOWED_STATIC_PREFIXES.some((prefix) => urlPath.startsWith(prefix));
}

function createAppServer(options = {}) {
  const rootDir = options.rootDir || ROOT_DIR;
  const siteDataPath = options.siteDataPath || SITE_DATA_PATH;
  const galleryPath = options.galleryPath || GALLERY_PATH;
  const adminConfigPath = options.adminConfigPath || ADMIN_CONFIG_PATH;
  const uploadsDir = options.uploadsDir || UPLOADS_DIR;

  const sessions = new Map();

  function getSession(req) {
    const cookies = parseCookies(req);
    const token = cookies.anniv_session;
    if (!token) return null;
    const session = sessions.get(token);
    if (!session) return null;
    if (Date.now() > session.expiresAt) {
      sessions.delete(token);
      return null;
    }
    return { token, ...session };
  }

  function requireAuth(req, res) {
    const session = getSession(req);
    if (!session) {
      sendJson(res, 401, { error: 'Unauthorized: Administrator login required' });
      return null;
    }
    return session;
  }

  async function handleStatic(req, res, urlPath) {
    let targetPath = urlPath === '/' ? '/index.html' : urlPath;
    if (!isStaticPathAllowed(targetPath)) {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }

    const normalized = path.normalize(targetPath).replace(/^(\.\.[/\\])+/, '');
    const fullPath = path.resolve(rootDir, `.${normalized}`);
    if (!fullPath.startsWith(rootDir + path.sep) && fullPath !== rootDir) {
      sendJson(res, 403, { error: 'Forbidden' });
      return;
    }

    try {
      const stat = await fs.stat(fullPath);
      if (!stat.isFile()) {
        sendJson(res, 404, { error: 'Not found' });
        return;
      }
      const ext = path.extname(fullPath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const data = await fs.readFile(fullPath);
      const cacheControl = targetPath.startsWith('/data/') ? 'no-store' : 'public, max-age=60';
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': cacheControl,
        'Content-Length': data.length
      });
      res.end(data);
    } catch (err) {
      if (err.code === 'ENOENT') {
        sendJson(res, 404, { error: 'Not found' });
        return;
      }
      throw err;
    }
  }

  async function handleApi(req, res, urlPath) {
    if (req.method === 'GET' && urlPath === '/api/health') {
      sendJson(res, 200, { ok: true, mode: 'node' });
      return;
    }

    if (req.method === 'GET' && urlPath === '/api/session') {
      const session = getSession(req);
      sendJson(res, 200, { authenticated: Boolean(session) });
      return;
    }

    if (req.method === 'POST' && urlPath === '/api/login') {
      const body = await readJsonBody(req, 8192);
      let cfg;
      try {
        cfg = await readJson(adminConfigPath);
      } catch {
        cfg = await ensureAdminConfig();
      }

      if (!verifyPassword(body.password, cfg.salt, cfg.passwordHash)) {
        sendJson(res, 401, { error: 'Invalid password' });
        return;
      }

      const token = crypto.randomBytes(32).toString('hex');
      sessions.set(token, { expiresAt: Date.now() + SESSION_TTL_MS });
      sendJson(
        res,
        200,
        { ok: true },
        { 'Set-Cookie': `anniv_session=${token}; HttpOnly; SameSite=Lax; Path=/` }
      );
      return;
    }

    if (req.method === 'POST' && urlPath === '/api/logout') {
      const session = getSession(req);
      if (session) sessions.delete(session.token);
      sendJson(
        res,
        200,
        { ok: true },
        { 'Set-Cookie': 'anniv_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0' }
      );
      return;
    }

    if (req.method === 'POST' && urlPath === '/api/photos') {
      if (!requireAuth(req, res)) return;
      const body = await readJsonBody(req);
      const imageData = typeof body.imageData === 'string' ? body.imageData : '';
      const match = /^data:(image\/(?:jpeg|jpg|png|webp|svg\+xml));base64,([A-Za-z0-9+/=]+)$/i.exec(imageData);
      if (!match) {
        sendJson(res, 400, { error: 'Valid base64 imageData is required' });
        return;
      }

      const mime = match[1].toLowerCase();
      const ext = DATA_URI_EXT[mime];
      const buffer = Buffer.from(match[2], 'base64');
      if (!buffer.length) {
        sendJson(res, 400, { error: 'Empty image payload' });
        return;
      }

      await fs.mkdir(uploadsDir, { recursive: true });
      const id = `photo-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const fileName = `${id}.${ext}`;
      const diskPath = path.join(uploadsDir, fileName);
      await fs.writeFile(diskPath, buffer);

      const relativeSrc = `uploads/${fileName}`;
      const newPhoto = {
        id,
        src: relativeSrc,
        caption: typeof body.caption === 'string' ? body.caption.trim() : '',
        year: typeof body.year === 'string' ? body.year.trim() : '',
        category: typeof body.category === 'string' ? body.category.trim() : 'પરિવાર',
        createdAt: new Date().toISOString()
      };

      const gallery = await readJson(galleryPath, { photos: [] });
      gallery.photos = [newPhoto, ...(Array.isArray(gallery.photos) ? gallery.photos : [])];
      await writeJson(galleryPath, gallery);

      if (body.setAsHero) {
        const siteData = await readJson(siteDataPath, {});
        siteData.heroPhoto = relativeSrc;
        await writeJson(siteDataPath, siteData);
      }

      sendJson(res, 201, { ok: true, photo: newPhoto });
      return;
    }

    if (req.method === 'DELETE' && urlPath.startsWith('/api/photos/')) {
      if (!requireAuth(req, res)) return;
      const photoId = decodeURIComponent(urlPath.slice('/api/photos/'.length));
      const gallery = await readJson(galleryPath, { photos: [] });
      const photos = Array.isArray(gallery.photos) ? gallery.photos : [];
      const target = photos.find((p) => p.id === photoId);
      if (!target) {
        sendJson(res, 404, { error: 'Photo not found' });
        return;
      }

      gallery.photos = photos.filter((p) => p.id !== photoId);
      await writeJson(galleryPath, gallery);

      if (typeof target.src === 'string' && target.src.startsWith('uploads/')) {
        const fileName = target.src.slice('uploads/'.length);
        const fullUploadPath = path.resolve(uploadsDir, fileName);
        if (fullUploadPath.startsWith(path.resolve(uploadsDir) + path.sep)) {
          await fs.unlink(fullUploadPath).catch(() => {});
        }
      }

      sendJson(res, 200, { ok: true, deletedId: photoId });
      return;
    }

    if (req.method === 'PUT' && urlPath === '/api/site-data') {
      if (!requireAuth(req, res)) return;
      const body = await readJsonBody(req, 512 * 1024);
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        sendJson(res, 400, { error: 'Invalid site data payload' });
        return;
      }

      const existing = await readJson(siteDataPath, {});
      const merged = {
        ...existing,
        ...body
      };
      await writeJson(siteDataPath, merged);
      sendJson(res, 200, merged);
      return;
    }

    if (req.method === 'PUT' && urlPath === '/api/admin-password') {
      if (!requireAuth(req, res)) return;
      const body = await readJsonBody(req, 8192);
      const newPassword = typeof body.newPassword === 'string' ? body.newPassword.trim() : '';
      if (newPassword.length < 4) {
        sendJson(res, 400, { error: 'Password must be at least 4 characters' });
        return;
      }

      const { salt, hash } = hashPassword(newPassword);
      await writeJson(adminConfigPath, {
        salt,
        passwordHash: hash,
        updatedAt: new Date().toISOString()
      });
      sendJson(res, 200, { ok: true });
      return;
    }

    sendJson(res, 404, { error: 'API route not found' });
  }

  return http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://localhost');
      const urlPath = reqUrl.pathname;

      if (urlPath.startsWith('/api/')) {
        await handleApi(req, res, urlPath);
        return;
      }

      if (req.method === 'GET' || req.method === 'HEAD') {
        await handleStatic(req, res, urlPath);
        return;
      }

      sendJson(res, 405, { error: 'Method not allowed' });
    } catch (err) {
      const status = err.statusCode || 500;
      sendJson(res, status, { error: err.message || 'Internal server error' });
    }
  });
}

if (require.main === module) {
  const PORT = Number(process.env.PORT) || 3000;
  ensureAdminConfig()
    .then(() => {
      const server = createAppServer();
      server.listen(PORT, () => {
        console.log(`Gujarati Anniversary website running at http://localhost:${PORT}`);
        console.log(`Hidden Admin Panel URL: http://localhost:${PORT}/admin.html`);
      });
    })
    .catch((err) => {
      console.error('Failed to start server:', err);
      process.exit(1);
    });
}

module.exports = { createAppServer };
