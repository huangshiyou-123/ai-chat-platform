import crypto from 'crypto';
import { config } from '../config.js';

const ALGORITHM = 'aes-256-cbc';
const IV_LENGTH = 16;

// Ensure key is exactly 32 bytes
function getKey() {
  const key = Buffer.from(config.aesKey, 'utf8');
  if (key.length >= 32) return key.subarray(0, 32);
  return Buffer.concat([key, Buffer.alloc(32 - key.length, 0)]);
}

export function encrypt(text) {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return iv.toString('hex') + ':' + encrypted.toString('hex');
}

export function decrypt(combined) {
  const [ivHex, encryptedHex] = combined.split(':');
  const iv = Buffer.from(ivHex, 'hex');
  const encrypted = Buffer.from(encryptedHex, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, getKey(), iv);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString('utf8');
}
