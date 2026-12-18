import { safeStorage } from 'electron';
import crypto from 'crypto';
import os from 'os';

const FALLBACK_SECRET = crypto
  .createHash('sha256')
  .update(`quoteforge-${os.hostname()}-${os.userInfo().username}`)
  .digest();

export function encryptSecret(plainText: string): string {
  if (!plainText) return '';
  try {
    if (safeStorage && safeStorage.isEncryptionAvailable()) {
      const buf = safeStorage.encryptString(plainText);
      return `safe:${buf.toString('base64')}`;
    }
  } catch {
    // Fallback below
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', FALLBACK_SECRET, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `aes:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptSecret(stored: string): string {
  if (!stored) return '';
  try {
    if (stored.startsWith('safe:')) {
      const buf = Buffer.from(stored.slice(5), 'base64');
      return safeStorage.decryptString(buf);
    }
    if (stored.startsWith('aes:')) {
      const parts = stored.split(':');
      if (parts.length !== 4) return '';
      const iv = Buffer.from(parts[1], 'base64');
      const tag = Buffer.from(parts[2], 'base64');
      const data = Buffer.from(parts[3], 'base64');
      const decipher = crypto.createDecipheriv('aes-256-gcm', FALLBACK_SECRET, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    }
  } catch {
    return '';
  }
  return stored;
}
