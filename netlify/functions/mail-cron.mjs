// Every 5 minutes: send scheduled emails, blasts and automated plan emails, then pull in
// new email from every connected mailbox.
import { runOutbox, syncMailbox, unseal } from '../lib/mail-core.mjs';
import { mailContext } from '../lib/mail-env.mjs';

export default async () => {
  const mc = mailContext();
  if (!mc.db || !mc.secret) return;
  const started = Date.now();
  try { const r = await runOutbox(mc); if (r.sent || r.failed) console.log('outbox', r); } catch (e) { console.error('outbox failed', e); }
  let rows = null;
  for (const key of await mc.kv.list('mailbox:')) {
    if (Date.now() - started > 22000) break; // stay inside the scheduled-function time limit
    const mb = unseal(mc.secret, await mc.kv.get(key));
    if (!mb || (mb.error && /Reconnect/.test(mb.error))) continue;
    try { rows = await mc.db.all(); const n = await syncMailbox(mc, mb, rows); if (n) console.log('synced', mb.provider, n); } catch (e) { console.error('sync failed', mb.provider, e.message); }
  }
};
export const config = { schedule: '*/5 * * * *' };
