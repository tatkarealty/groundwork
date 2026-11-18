// Shared CRM data. Every request must come from a signed-in user.
import { SECURITY_HEADERS } from '../lib/session.mjs';
import { clean } from '../lib/db.mjs';
import { signedIn } from '../lib/ctx.mjs';
import { HOOKS_BLOB, contactPayload, txPayload, deliver } from '../lib/hooks.mjs';
import { makeAccess } from '../lib/access.mjs';
import { publicEnvelope } from '../lib/esign-core.mjs';

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...SECURITY_HEADERS, 'Content-Type': 'application/json' } });

export default async (req, context) => {
  const c = await signedIn(req, json);
  if (c.error) return c.error;
  const { me, authUsers, store, db } = c;
  if (!db) return json({ error: 'The database is not connected yet.', code: 'no_db' }, 503);

  try {
    if (req.method === 'GET') {
      // Is a lead page or booking link address free? (Checks pages this login can't see too.)
      const q = new URL(req.url).searchParams;
      if (q.get('slug')) {
        const [kind, slug] = q.get('slug').split(':');
        if (!['leadpages', 'bookings'].includes(kind)) return json({ error: 'Not found.' }, 404);
        return json({ taken: (await db.list(kind)).some((r) => r.data?.slug === slug && r.id !== q.get('id')) });
      }
      const rows = await db.all();
      const access = makeAccess(me, rows, authUsers);
      const visible = (access.full ? rows : rows.filter(access.canSee)).map((r) => (r.kind === 'envelopes' ? { ...r, data: publicEnvelope(r.data) } : r));
      // Agents on outside teams (other brokerages) review their own documents, so the
      // broker's review queue leaves them out.
      let external = [];
      if (access.owner) {
        const teams = (await store.get('teams', { type: 'json' })) || {};
        const extEmails = new Set(Object.values(authUsers).filter((u) => u.team && teams[u.team]?.external).map((u) => u.email.toLowerCase()));
        external = rows.filter((r) => r.kind === 'users' && extEmails.has(String(r.data.email || '').toLowerCase())).map((r) => r.id);
      }
      return json({ records: visible, sides: access.sides, external });
    }
    if (req.method === 'POST') {
      const origin = req.headers.get('origin');
      if (origin && new URL(origin).host !== new URL(req.url).host) return json({ error: 'Cross-site request blocked.' }, 403);
      const body = await req.json().catch(() => ({}));
      // Documents are written only by /api/docs (server-stamped history), and transaction
      // records are never deleted — Arizona brokers must keep them for 5 years.
      // Signing requests (envelopes) are written only by /api/esign and /sign.
      const serverOnly = ['docs', 'envelopes', 'optouts', 'outbox', 'blasts', 'emailstats', 'emailoptouts', 'reviewreqs'];
      let upserts = clean(body.upserts, true).filter((x) => !serverOnly.includes(x.kind));
      let deletes = clean(body.deletes, false).filter((x) => !serverOnly.includes(x.kind) && x.kind !== 'transactions');
      let skipped = 0;
      if (me.role !== 'owner') {
        const access = makeAccess(me, await db.all(), authUsers);
        // New contacts in this batch count when checking their tasks, deals and notes.
        const newContacts = upserts.filter((x) => x.kind === 'contacts' && access.canWrite('contacts', x.id, x.data));
        access.addContacts(newContacts);
        const n = upserts.length + deletes.length;
        upserts = upserts.filter((x) => access.canWrite(x.kind, x.id, x.data));
        deletes = deletes.filter((x) => access.canWrite(x.kind, x.id, null));
        skipped = n - upserts.length - deletes.length;
      }
      // Webhooks: brand-new people and transaction files (not bulk imports).
      let fire = null;
      const hooks = upserts.some((x) => x.kind === 'contacts' || x.kind === 'transactions') ? (await store.get(HOOKS_BLOB, { type: 'json' })) || {} : {};
      if (Object.keys(hooks).length) {
        const cs = upserts.filter((x) => x.kind === 'contacts'), ts = upserts.filter((x) => x.kind === 'transactions');
        const [oldC, oldT] = await Promise.all([db.ids('contacts', cs.map((x) => x.id)), db.ids('transactions', ts.map((x) => x.id))]);
        const newC = cs.filter((x) => !oldC.has(x.id)), newT = ts.filter((x) => !oldT.has(x.id));
        if (newC.length + newT.length && newC.length <= 25) fire = async () => {
          const users = (await db.list('users')).map((r) => r.data);
          for (const x of newC) await deliver(store, 'lead.created', { ...contactPayload(x.data, users), via: 'added in Groundwork' }, { company: c.orgInfo?.name });
          for (const x of newT) await deliver(store, 'transaction.opened', txPayload(x.data, users), { company: c.orgInfo?.name });
        };
      }
      if (upserts.length) await db.upsert(upserts, me.email);
      if (fire) { const p = fire().catch((e) => console.error('webhooks', e.message)); if (context?.waitUntil) context.waitUntil(p); else await p; }
      if (deletes.length) await db.remove(deletes);
      return json({ ok: true, saved: upserts.length, deleted: deletes.length, skipped });
    }
    return json({ error: 'Not found.' }, 404);
  } catch (e) {
    console.error(e);
    const missing = /relation .* does not exist|Could not find the table|PGRST205|42P01/.test(e.message);
    return json({ error: missing ? 'The database table is missing. Run the setup SQL in Supabase.' : 'The database could not be reached. Try again.', code: missing ? 'no_table' : 'db_error' }, 502);
  }
};

export const config = { path: '/api/data' };
