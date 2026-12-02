'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createAppServer } = require('../server');
const { hashPassword } = require('../lib/auth');
const { ROOT_DIR, writeJson, readJson } = require('../lib/data-store');

async function setupIsolatedServer(t) {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'anniv-test-'));
  const dataDir = path.join(tmpDir, 'data');
  const uploadsDir = path.join(tmpDir, 'uploads');
  await fs.mkdir(dataDir, { recursive: true });
  await fs.mkdir(uploadsDir, { recursive: true });

  const siteDataPath = path.join(dataDir, 'site-data.json');
  const galleryPath = path.join(dataDir, 'gallery.json');
  const adminConfigPath = path.join(dataDir, 'admin-config.json');

  const initialSiteData = await readJson(path.join(ROOT_DIR, 'data/site-data.json'));
  const initialGallery = await readJson(path.join(ROOT_DIR, 'data/gallery.json'));
  const { salt, hash } = hashPassword('testpass123');

  await writeJson(siteDataPath, initialSiteData);
  await writeJson(galleryPath, initialGallery);
  await writeJson(adminConfigPath, {
    salt,
    passwordHash: hash,
    updatedAt: new Date().toISOString()
  });

  const server = createAppServer({
    rootDir: ROOT_DIR,
    siteDataPath,
    galleryPath,
    adminConfigPath,
    uploadsDir
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  return { baseUrl, siteDataPath, galleryPath, adminConfigPath, uploadsDir };
}

test('Public site hides admin panel and protects internal server files', async (t) => {
  const { baseUrl } = await setupIsolatedServer(t);

  const indexRes = await fetch(`${baseUrl}/`);
  assert.equal(indexRes.status, 200);
  const indexHtml = await indexRes.text();
  assert.match(indexHtml, /હેપ્પી એનિવર્સરી/);
  assert.equal(indexHtml.includes('admin.html'), false);

  const appJsRes = await fetch(`${baseUrl}/js/app.js`);
  assert.equal(appJsRes.status, 200);
  const appJs = await appJsRes.text();
  assert.equal(appJs.includes('admin.html'), false);
  assert.equal(appJs.includes('/api/login'), false);

  const serverJsRes = await fetch(`${baseUrl}/server.js`);
  assert.equal(serverJsRes.status, 404);

  const pkgRes = await fetch(`${baseUrl}/package.json`);
  assert.equal(pkgRes.status, 404);

  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  assert.deepEqual(await healthRes.json(), { ok: true, mode: 'node' });
});

test('Admin endpoints require authentication and support photo upload/delete, site edits, and password rotation', async (t) => {
  const { baseUrl, galleryPath, siteDataPath, uploadsDir } = await setupIsolatedServer(t);

  // Unauthenticated upload must fail
  const unauthUpload = await fetch(`${baseUrl}/api/photos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageData: 'data:image/png;base64,AAAA', caption: 'test' })
  });
  assert.equal(unauthUpload.status, 401);

  // Wrong password must fail
  const badLogin = await fetch(`${baseUrl}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: 'wrong' })
  });
  assert.equal(badLogin.status, 401);

  // Valid login succeeds and returns session cookie
  const goodLogin = await fetch(`${baseUrl}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: 'testpass123' })
  });
  assert.equal(goodLogin.status, 200);
  const setCookie = goodLogin.headers.get('set-cookie');
  assert.ok(setCookie && setCookie.includes('anniv_session='));
  const cookieHeader = setCookie.split(';')[0];

  // Session check confirms authenticated
  const sessRes = await fetch(`${baseUrl}/api/session`, {
    headers: { Cookie: cookieHeader }
  });
  assert.deepEqual(await sessRes.json(), { authenticated: true });

  // Upload a valid 1x1 PNG image as hero
  const tinyPngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const uploadRes = await fetch(`${baseUrl}/api/photos`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieHeader
    },
    body: JSON.stringify({
      imageData: `data:image/png;base64,${tinyPngBase64}`,
      caption: 'પપ્પા અને મમ્મીની ખાસ યાદ',
      year: '૨૦૨૬',
      category: 'પરિવાર',
      setAsHero: true
    })
  });
  assert.equal(uploadRes.status, 201);
  const uploadBody = await uploadRes.json();
  assert.equal(uploadBody.ok, true);
  assert.ok(uploadBody.photo.src.startsWith('uploads/photo-'));

  const fileName = uploadBody.photo.src.replace('uploads/', '');
  const diskStat = await fs.stat(path.join(uploadsDir, fileName));
  assert.ok(diskStat.size > 0);

  const updatedGallery = await readJson(galleryPath);
  assert.equal(updatedGallery.photos[0].id, uploadBody.photo.id);

  const updatedSite = await readJson(siteDataPath);
  assert.equal(updatedSite.heroPhoto, uploadBody.photo.src);

  // Update site details
  const siteUpdateRes = await fetch(`${baseUrl}/api/site-data`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieHeader
    },
    body: JSON.stringify({ coupleDisplayName: 'રમેશભાઈ અને સવિતાબેન' })
  });
  assert.equal(siteUpdateRes.status, 200);
  const savedSite = await readJson(siteDataPath);
  assert.equal(savedSite.coupleDisplayName, 'રમેશભાઈ અને સવિતાબેન');

  // Delete uploaded photo
  const deleteRes = await fetch(`${baseUrl}/api/photos/${encodeURIComponent(uploadBody.photo.id)}`, {
    method: 'DELETE',
    headers: { Cookie: cookieHeader }
  });
  assert.equal(deleteRes.status, 200);
  const galleryAfterDelete = await readJson(galleryPath);
  assert.equal(galleryAfterDelete.photos.some((p) => p.id === uploadBody.photo.id), false);
  await assert.rejects(fs.stat(path.join(uploadsDir, fileName)));

  // Rotate admin password
  const pwRes = await fetch(`${baseUrl}/api/admin-password`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieHeader
    },
    body: JSON.stringify({ newPassword: 'newsecret99' })
  });
  assert.equal(pwRes.status, 200);

  const oldPwLogin = await fetch(`${baseUrl}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: 'testpass123' })
  });
  assert.equal(oldPwLogin.status, 401);

  const newPwLogin = await fetch(`${baseUrl}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: 'newsecret99' })
  });
  assert.equal(newPwLogin.status, 200);
});
