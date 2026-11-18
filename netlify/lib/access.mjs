// Decides which records a login may see and change.
//  - Owner (broker): everything.
//  - Team lead: their team's people (assigned to anyone on the team), on the sides they have.
//  - Agent: their own people (assigned to them or shared with them as a collaborator).
// Deals, tasks, notes, transactions and documents follow the person they belong to.
import { sidesOf } from './auth-core.mjs';

const RES_PIPELINES = ['buyers', 'sellers'];
export const dealSide = (d) => d.side || (RES_PIPELINES.includes(d.pipeline) ? 'res' : 'com');
const contactSides = (c) => (Array.isArray(c.sides) && c.sides.length ? c.sides : ['res']);
const OWNER_ONLY = ['plans', 'templates', 'settings'];
const txSide = (t) => t.side || 'res';
const low = (e) => String(e || '').toLowerCase();

// authUsers: the login records ({ email: { role, team } }), used to work out who is on a team.
export function makeAccess(user, rows, authUsers = {}) {
  const sides = sidesOf(user);
  const owner = user.role === 'owner';
  const crmUsers = rows.filter((r) => r.kind === 'users').map((r) => r.data);
  // Which logins this person covers: a lead covers their team, an agent covers themselves.
  const covered = new Set([low(user.email)]);
  if (user.role === 'lead' && user.team) for (const u of Object.values(authUsers)) if (u.team === user.team) covered.add(low(u.email));
  const scopeIds = new Set(crmUsers.filter((u) => covered.has(low(u.email))).map((u) => u.id));
  const myId = crmUsers.find((u) => low(u.email) === low(user.email))?.id || null;
  const inScope = (agentId) => owner || (!!agentId && scopeIds.has(agentId));

  const contacts = new Map(rows.filter((r) => r.kind === 'contacts').map((r) => [r.id, r.data]));
  const contactVisible = (c) => !!c && contactSides(c).some((x) => sides.includes(x)) && (owner || inScope(c.agentId) || (c.collaborators || []).some(inScope));
  const allowedContact = (id) => contactVisible(contacts.get(id));
  const txs = new Map(rows.filter((r) => r.kind === 'transactions').map((r) => [r.id, r.data]));
  const txVisible = (t) => !!t && (owner || (sides.includes(txSide(t)) && (inScope(t.agentId) || (t.contactId && allowedContact(t.contactId)))));
  // A transaction stays visible even if its person is later removed (records are kept).
  const allowedTx = (id) => txVisible(txs.get(id));

  function canSee(r) {
    if (owner) return true;
    const d = r.data || {};
    switch (r.kind) {
      case 'contacts': return contactVisible(d);
      case 'deals': return sides.includes(dealSide(d)) && (d.contactId ? allowedContact(d.contactId) : inScope(d.agentId));
      case 'tasks': case 'appts': return d.contactId ? allowedContact(d.contactId) : !d.agentId || inScope(d.agentId);
      case 'activities': return d.contactId ? allowedContact(d.contactId) : true;
      case 'transactions': return txVisible(d);
      case 'docs': return allowedTx(d.txId);
      // Signing requests follow their transaction, else their client, else whoever sent them.
      case 'reviewreqs': return !!d.txId && allowedTx(d.txId);
      case 'envelopes': return (d.txId && allowedTx(d.txId)) || (d.contactId && allowedContact(d.contactId)) || covered.has(low(d.createdBy?.email));
      // Scheduled emails follow their person; blasts and their stats follow the sender.
      case 'outbox': return d.contactId ? allowedContact(d.contactId) : covered.has(low(d.by?.email));
      case 'blasts': return covered.has(low(d.by?.email));
      case 'emailstats': return true; // open/click counts only, keyed by an unguessable id
      // Lead pages and booking links belong to an agent; leads see their team's.
      case 'leadpages': case 'bookings': return inScope(d.agentId);
      default: return true; // users, plans, templates, lists, settings, emailoptouts
    }
  }

  // For writes: check the incoming version and, for updates/deletes, the stored one.
  function canWrite(kind, id, data) {
    if (owner) return true;
    if (OWNER_ONLY.includes(kind)) return false;
    if (kind === 'users') return !data || low(data.email) === low(user.email);
    const existing = rows.find((r) => r.kind === kind && r.id === id);
    if (existing && !canSee(existing)) return false;
    if (!data) return true;
    if (kind === 'contacts') {
      // An agent can't move a contact onto a side they don't have, or drop a side they can't see.
      const before = existing ? contactSides(existing.data) : [];
      const after = contactSides(data);
      const hidden = before.filter((x) => !sides.includes(x));
      if (!(after.some((x) => sides.includes(x)) && after.every((x) => sides.includes(x) || before.includes(x)) && hidden.every((x) => after.includes(x)))) return false;
      // Reassigning: a lead can move people within their team; agents can't reassign.
      if (existing && (data.agentId || null) !== (existing.data.agentId || null)) return user.role === 'lead' && inScope(data.agentId);
      return true;
    }
    if (kind === 'leadpages' || kind === 'bookings') return inScope(data.agentId);
    if (kind === 'deals' && !sides.includes(dealSide(data))) return false;
    if (kind === 'transactions') return sides.includes(txSide(data)) && (inScope(data.agentId) || (!!data.contactId && allowedContact(data.contactId)));
    if (data.contactId && !allowedContact(data.contactId)) return false;
    return true;
  }

  return {
    sides, full: owner, owner, myId, inScope, canSee, canWrite, allowedTx, allowedContact,
    addContacts: (list) => list.forEach((x) => contacts.set(x.id, x.data)),
  };
}
