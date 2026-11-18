// Companies (tenants). Every company gets its own private workspace: its own rows in
// gw_records (org column), its own files (storage prefix), its own blobs (key prefix),
// and its own signing secret, so a link or token made for one company never works in another.
//
// 'main' is the original company (Tatka Realty). It keeps the unprefixed blob keys and
// storage paths it has always used, so nothing had to move.
import { createHmac } from 'node:crypto';

export const MAIN = 'main';
export const ORGS_BLOB = 'orgs';
export const REQUESTS_BLOB = 'requests';
export const MAIN_NAME = 'Tatka Realty';

export const validOrg = (o) => o === MAIN || /^o[0-9a-f]{10}$/.test(String(o || ''));
export const orgOf = (u) => (u && validOrg(u.org) ? u.org : MAIN);

// Blob key / storage path prefix for a company.
export const prefixFor = (org) => (org === MAIN ? '' : `o/${org}/`);

// Per-company secret for everything signed outside the login session (signing links,
// email tracking, unsubscribe, OAuth state, sealed mailbox tokens).
export const orgSecret = (secret, org) => (!secret || org === MAIN ? secret : createHmac('sha256', secret).update('org|' + org).digest('base64url'));

// Public links for a company carry it in the path: https://groundhq.app/o/<org>/sign/...
export const baseFor = (origin, org) => (org === MAIN ? origin : `${origin}/o/${org}`);

// Reads `/o/<org>/rest` → { org, path: '/rest' }. Paths without the prefix are the main company.
export function orgFromPath(pathname) {
  const m = /^\/o\/([^/]+)(\/.*)?$/.exec(pathname);
  if (!m) return { org: MAIN, path: pathname };
  return validOrg(m[1]) ? { org: m[1], path: m[2] || '/' } : { org: null, path: m[2] || '/' };
}

// A Netlify Blobs store (or test double) seen through a company's key prefix.
export function scopeStore(store, org) {
  const p = prefixFor(org);
  if (!p) return store;
  return {
    get: (k, o) => store.get(p + k, o),
    set: (k, v, o) => store.set(p + k, v, o),
    setJSON: (k, v, o) => store.setJSON(p + k, v, o),
    delete: (k) => store.delete(p + k),
    list: async (o = {}) => {
      const r = await store.list({ ...o, prefix: p + (o.prefix || '') });
      return { ...r, blobs: (r.blobs || []).map((b) => ({ ...b, key: b.key.slice(p.length) })) };
    },
  };
}

export async function loadOrgs(store) {
  return (await store.get(ORGS_BLOB, { type: 'json', consistency: 'strong' })) || {};
}

// The company record for a user, or a refusal reason.
export async function orgStatus(store, user) {
  const org = orgOf(user);
  if (org === MAIN) return { org, info: { id: MAIN, name: MAIN_NAME, status: 'active' } };
  const info = (await loadOrgs(store))[org];
  if (!info || info.status === 'deleted') return { org, blocked: 'deleted' };
  if (info.status === 'suspended') return { org, blocked: 'suspended', info };
  // A no-card free trial that has run out: only billing works until a card is added.
  if (info.trial && !info.billing?.subscription && Date.now() > Date.parse(info.trial.endsAt)) return { org, blocked: 'trial', info };
  return { org, info };
}

// Platform admins run the Platform page (company list, sign-up requests). They never get
// another company's data: no route reads across companies.
export const isPlatformAdmin = (u) => !!u && orgOf(u) === MAIN && u.role === 'owner';

// Commercial is an add-on: Tatka Realty has it; other companies only when it's switched on
// for them on the Platform page.
export const commercialOn = (info) => !info || info.id === MAIN || info.commercial === true;
// Marks a signed-in login as residential-only for this request (never saved).
export const applyAddOns = (user, info) => { if (user && !commercialOn(info)) Object.defineProperty(user, 'resOnly', { value: true, enumerable: false, configurable: true }); return user; };
