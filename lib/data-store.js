'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { hashPassword } = require('../lib/auth');

const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const SITE_DATA_PATH = path.join(DATA_DIR, 'site-data.json');
const GALLERY_PATH = path.join(DATA_DIR, 'gallery.json');
const ADMIN_CONFIG_PATH = path.join(DATA_DIR, 'admin-config.json');
const UPLOADS_DIR = path.join(ROOT_DIR, 'uploads');

async function readJson(filePath, fallback = null) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    if (err.code === 'ENOENT' && fallback !== null) {
      return fallback;
    }
    throw err;
  }
}

async function writeJson(filePath, data) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tempPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  await fs.rename(tempPath, filePath);
}

async function ensureAdminConfig(defaultPassword = 'admin123') {
  try {
    const existing = await readJson(ADMIN_CONFIG_PATH);
    if (existing && existing.salt && existing.passwordHash) {
      return existing;
    }
  } catch {
    // Will create default config below
  }
  const { salt, hash } = hashPassword(defaultPassword);
  const config = {
    salt,
    passwordHash: hash,
    updatedAt: new Date().toISOString()
  };
  await writeJson(ADMIN_CONFIG_PATH, config);
  return config;
}

module.exports = {
  ROOT_DIR,
  DATA_DIR,
  SITE_DATA_PATH,
  GALLERY_PATH,
  ADMIN_CONFIG_PATH,
  UPLOADS_DIR,
  readJson,
  writeJson,
  ensureAdminConfig
};
