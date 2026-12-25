import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCb);
const KEY_LENGTH = 64;
const SALT_BYTES = 16;

export interface AppLockRecord {
  algorithm: 'scrypt';
  salt: string;
  hash: string;
  keyLen: number;
}

export function isAppLockRecord(value: unknown): value is AppLockRecord {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const rec = value as Record<string, unknown>;
  return (
    rec.algorithm === 'scrypt' &&
    typeof rec.salt === 'string' &&
    /^[0-9a-f]+$/i.test(rec.salt) &&
    rec.salt.length >= 16 &&
    typeof rec.hash === 'string' &&
    /^[0-9a-f]+$/i.test(rec.hash) &&
    typeof rec.keyLen === 'number' &&
    Number.isInteger(rec.keyLen) &&
    rec.keyLen >= 32 &&
    rec.keyLen <= 128
  );
}

export async function hashPassword(password: string): Promise<AppLockRecord> {
  if (password.length < 4 || password.length > 256) {
    throw new Error('Password must be between 4 and 256 characters');
  }
  const salt = randomBytes(SALT_BYTES);
  const derived = (await scrypt(password, salt, KEY_LENGTH)) as Buffer;
  return {
    algorithm: 'scrypt',
    salt: salt.toString('hex'),
    hash: derived.toString('hex'),
    keyLen: KEY_LENGTH,
  };
}

export async function verifyPassword(password: string, record: AppLockRecord): Promise<boolean> {
  if (password.length === 0 || password.length > 256) {
    return false;
  }
  const salt = Buffer.from(record.salt, 'hex');
  const expected = Buffer.from(record.hash, 'hex');
  if (expected.length !== record.keyLen) {
    return false;
  }
  const derived = (await scrypt(password, salt, record.keyLen)) as Buffer;
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}
