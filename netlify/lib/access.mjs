// Decides which records a login may see and change, based on their sides
// (residential / commercial) and role. Owners see everything.
import { sidesOf } from './auth-core.mjs';

const RES_PIPELINES = ['buyers', 'sellers'];
export const dealSide = (d) => d.side || (RES_PIPELINES.includes(d.pipeline) ? 'res' : 'com');
const contactSides = (c) => (Array.isArray(c.sides) && c.sides.length ? c.sides : ['res']);
const OWNER_ONLY = ['plans', 'templates', 'settings'];
const txSide = (t) => t.side || 'res';

export function makeAccess(user, rows) {
  const sides = sidesOf(user);
  const full = user.role === 'owner' || sides.length === 2;
  const contacts = new Map(rows.filter((r) => r.kind === 'contacts').map((r) => [r.id, r.data]));
  const allowedContact = (id) => { const c = contacts.get(id); return !!c && contactSides(c).some((x) => sides.includes(x)); };
  const txs = new Map(rows.filter((r) => r.kind === 'transactions').map((r) => [r.id, r.data]));
  // A transaction is visible on its own side; it stays visible even if the contact is later removed (records are kept).
  const allowedTx = (id) => { const t = txs.get(id); return !!t && (full || sides.includes(txSide(t))); };

  function canSee(r) {
    if (full) return true;
    const d = r.data || {};
    switch (r.kind) {
      case 'contacts': return contactSides(d).some((x) => sides.includes(x));
      case 'deals': return sides.includes(dealSide(d)) && (!d.contactId || allowedContact(d.contactId));
      case 'tasks': case 'appts': case 'activities': return !d.contactId || allowedContact(d.contactId);
      case 'transactions': return sides.includes(txSide(d));
      case 'docs': case 'envelopes': return allowedTx(d.txId);
      default: return true; // users, plans, templates, lists, settings
    }
  }

  // For writes: check the incoming version and, for updates/deletes, the stored one.
  function canWrite(kind, id, data) {
    if (user.role === 'owner') return true;
    if (OWNER_ONLY.includes(kind)) return false;
    if (kind === 'users') return !data || (data.email || '').toLowerCase() === user.email;
    const existing = rows.find((r) => r.kind === kind && r.id === id);
    if (existing && !canSee(existing)) return false;
    if (!data) return true;
    if (kind === 'contacts') {
      // An agent can't move a contact onto a side they don't have, or drop a side they can't see.
      const before = existing ? contactSides(existing.data) : [];
      const after = contactSides(data);
      const hidden = before.filter((x) => !sides.includes(x));
      return after.some((x) => sides.includes(x)) && after.every((x) => sides.includes(x) || before.includes(x)) && hidden.every((x) => after.includes(x));
    }
    if (kind === 'deals' && !sides.includes(dealSide(data))) return false;
    if (kind === 'transactions') return sides.includes(txSide(data));
    if (data.contactId && !allowedContact(data.contactId)) {
      // Allow records for a contact created in the same batch.
      return false;
    }
    return true;
  }

  return { sides, full, canSee, canWrite, allowedTx, addContacts: (list) => list.forEach((x) => contacts.set(x.id, x.data)) };
}
