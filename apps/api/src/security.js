/**
 * Password hashing (scrypt), opaque session tokens and one-time codes.
 * Only hashes are stored: a database leak exposes neither passwords, sessions nor codes.
 */
import { randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual, createHash } from 'node:crypto';

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64, maxmem: 64 * 1024 * 1024 };

function scryptAsync(password, salt, { N, r, p, keylen, maxmem }) {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keylen, { N, r, p, maxmem }, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

/** → "scrypt$N$r$p$saltB64$hashB64" */
export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password.normalize('NFKC'), salt, SCRYPT);
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('base64'), key.toString('base64')].join('$');
}

export async function verifyPassword(password, stored) {
  const [alg, N, r, p, saltB64, hashB64] = String(stored || '').split('$');
  if (alg !== 'scrypt') return false;
  const expected = Buffer.from(hashB64, 'base64');
  const key = await scryptAsync(password.normalize('NFKC'), Buffer.from(saltB64, 'base64'), {
    N: Number(N), r: Number(r), p: Number(p), keylen: expected.length, maxmem: SCRYPT.maxmem,
  });
  return key.length === expected.length && timingSafeEqual(key, expected);
}

/** A hash to compare against when the account does not exist, so response times do not reveal it. */
let dummyHash = null;
export async function burnPasswordCheck(password) {
  dummyHash ||= await hashPassword('lumiere-dummy-password');
  await verifyPassword(password, dummyHash);
}

export const sha256 = (value) => createHash('sha256').update(String(value)).digest('hex');

export function safeEqualHex(a, b) {
  const x = Buffer.from(String(a), 'hex');
  const y = Buffer.from(String(b), 'hex');
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

export const newId = () => randomUUID();
export const newSessionToken = () => randomBytes(32).toString('base64url');
export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0');

export const nowIso = () => new Date().toISOString();
export const addMinutes = (min, from = Date.now()) => new Date(from + min * 60_000).toISOString();
