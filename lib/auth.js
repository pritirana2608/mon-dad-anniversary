'use strict';

const crypto = require('node:crypto');

/**
 * Generates a salted SHA-256 hex digest matching Web Crypto SubtleCrypto SHA-256.
 * Format hashed: `${salt}:${password}`
 */
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto
    .createHash('sha256')
    .update(`${salt}:${password}`, 'utf8')
    .digest('hex');
  return { salt, hash };
}

/**
 * Constant-time verification of a password against stored salt + SHA-256 hex hash.
 */
function verifyPassword(password, salt, expectedHash) {
  if (typeof password !== 'string' || !salt || !expectedHash) {
    return false;
  }
  const { hash } = hashPassword(password, salt);
  const actualBuf = Buffer.from(hash, 'hex');
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

module.exports = {
  hashPassword,
  verifyPassword
};
