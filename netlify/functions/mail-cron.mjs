// Every 5 minutes, for each active company in turn: send scheduled emails, blasts and
// automated plan emails, then pull in new email from that company's connected mailboxes.
import { getStore } from '@netlify/blobs';
import { runOutbox, syncMailbox, unseal } from '../lib/mail-core.mjs';
import { mailContext } from '../lib/mail-env.mjs';
import { STORE } from '../lib/session.mjs';
import { MAIN, loadOrgs } from '../lib/tenant.mjs';

export default async () => {
  const started = Date.now();
  const orgs = [MAIN, ...Object.values(await loadOrgs(getStore({ name: STORE, consistency: 'strong' }))).filter((o) => o.status === 'active').map((o) => o.id)];
  for (const org of orgs) {
    if (Date.now() - started > 20000) break; // stay inside the scheduled-function time limit
    const mc = mailContext(null, org);
    if (!mc.db || !mc.secret) return;
    try { const r = await runOutbox(mc); if (r.sent || r.failed) console.log('outbox', org, r); } catch (e) { console.error('outbox failed', org, e); }
    let rows = null;
    for (const key of await mc.kv.list('mailbox:')) {
      if (Date.now() - started > 22000) break;
      const mb = unseal(mc.secret, await mc.kv.get(key));
      if (!mb || (mb.error && /Reconnect/.test(mb.error))) continue;
      try { rows = await mc.db.all(); const n = await syncMailbox(mc, mb, rows); if (n) console.log('synced', org, mb.provider, n); } catch (e) { console.error('sync failed', org, mb.provider, e.message); }
    }
  }
};
export const config = { schedule: '*/5 * * * *' };
