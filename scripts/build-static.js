'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { ROOT_DIR, readJson } = require('../lib/data-store');

const REQUIRED_PATHS = [
  'index.html',
  'admin.html',
  '.nojekyll',
  'robots.txt',
  'css/styles.css',
  'css/admin.css',
  'js/app.js',
  'js/admin.js',
  'data/site-data.json',
  'data/gallery.json',
  'data/admin-config.json'
];

const STATIC_ASSETS_DIRS = ['css', 'js', 'data', 'assets', 'uploads'];
const STATIC_ROOT_FILES = ['index.html', 'admin.html', '.nojekyll', 'robots.txt'];

async function copyDir(srcDir, destDir) {
  await fs.mkdir(destDir, { recursive: true });
  const entries = await fs.readdir(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const src = path.join(srcDir, entry.name);
    const dest = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      await copyDir(src, dest);
    } else if (entry.isFile()) {
      await fs.copyFile(src, dest);
    }
  }
}

async function main() {
  for (const rel of REQUIRED_PATHS) {
    const full = path.join(ROOT_DIR, rel);
    await fs.access(full);
  }

  const siteData = await readJson(path.join(ROOT_DIR, 'data/site-data.json'));
  const gallery = await readJson(path.join(ROOT_DIR, 'data/gallery.json'));
  const adminCfg = await readJson(path.join(ROOT_DIR, 'data/admin-config.json'));

  if (!siteData.coupleDisplayName) {
    throw new Error('data/site-data.json is missing coupleDisplayName');
  }
  if (!Array.isArray(gallery.photos)) {
    throw new Error('data/gallery.json must contain a photos array');
  }
  if (!adminCfg.salt || !adminCfg.passwordHash) {
    throw new Error('data/admin-config.json is missing salt or passwordHash');
  }

  const indexHtml = await fs.readFile(path.join(ROOT_DIR, 'index.html'), 'utf8');
  if (indexHtml.includes('admin.html')) {
    throw new Error('Security check failed: public index.html must not link to admin.html');
  }

  const distDir = path.join(ROOT_DIR, 'dist');
  await fs.rm(distDir, { recursive: true, force: true });
  await fs.mkdir(distDir, { recursive: true });

  for (const file of STATIC_ROOT_FILES) {
    await fs.copyFile(path.join(ROOT_DIR, file), path.join(distDir, file));
  }
  for (const dir of STATIC_ASSETS_DIRS) {
    await copyDir(path.join(ROOT_DIR, dir), path.join(distDir, dir));
  }

  console.log(`Static build verified and exported to dist/ (${gallery.photos.length} gallery photos).`);
  console.log('You can deploy the repository root directly on GitHub Pages (main branch -> / root).');
}

main().catch((err) => {
  console.error('Build failed:', err.message);
  process.exit(1);
});
