// API keys for websites and other tools that send leads into Groundwork.
// Only a SHA-256 hash of each key is stored; the key itself is shown once.
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';

export const KEYS_BLOB = 'apikeys';
const sha = (s) => createHash('sha256').update(s).digest();

export function newKey() {
  const key = 'gw_' + randomBytes(24).toString('base64url');
  return { key, hash: sha(key).toString('hex'), prefix: key.slice(0, 9) };
}

export function findKey(keys, presented) {
  if (!presented || typeof presented !== 'string' || !presented.startsWith('gw_')) return null;
  const h = sha(presented);
  for (const k of Object.values(keys || {})) {
    if (k.revoked) continue;
    const stored = Buffer.from(k.hash, 'hex');
    if (stored.length === h.length && timingSafeEqual(stored, h)) return k;
  }
  return null;
}

export const normOrigin = (o) => { try { const u = new URL(String(o).trim().includes('://') ? String(o).trim() : 'https://' + String(o).trim()); return u.origin.toLowerCase(); } catch { return null; } };

export const publicKey = (k) => ({ id: k.id, name: k.name, prefix: k.prefix, source: k.source, side: k.side, origins: k.origins || [], created: k.created, lastUsed: k.lastUsed || null, uses: k.uses || 0, revoked: !!k.revoked });
