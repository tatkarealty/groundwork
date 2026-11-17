// Thin client for the Supabase table `gw_records`, called only from the server
// with the secret key. The browser never sees the key.

export const KINDS = ['contacts', 'deals', 'tasks', 'appts', 'activities', 'plans', 'templates', 'lists', 'users', 'settings', 'transactions', 'docs', 'envelopes', 'optouts', 'outbox', 'blasts', 'emailstats', 'emailoptouts'];
const TABLE = 'gw_records';
const PAGE = 1000;

// Every query is pinned to one company (`org`); there is no way to read across companies.
export function makeDb({ url, key, org = 'main', fetchImpl = fetch }) {
  if (!url || !key) return null;
  const O = 'org=eq.' + encodeURIComponent(org) + '&';
  const base = url.replace(/\/$/, '') + '/rest/v1/' + TABLE;
  const headers = { apikey: key, 'Content-Type': 'application/json' };
  if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key; // legacy service_role JWT

  async function req(path, init = {}) {
    const r = await fetchImpl(base + path, { ...init, headers: { ...headers, ...(init.headers || {}) } });
    if (!r.ok) {
      const text = await r.text().catch(() => '');
      const err = new Error(`Database error ${r.status}: ${text.slice(0, 300)}`);
      err.status = r.status;
      throw err;
    }
    return r;
  }

  return {
    async all() {
      const rows = [];
      for (let from = 0; ; from += PAGE) {
        const r = await req('?' + O + 'select=kind,id,data&order=kind.asc,id.asc', { headers: { Range: `${from}-${from + PAGE - 1}`, 'Range-Unit': 'items' } });
        const page = await r.json();
        rows.push(...page);
        if (page.length < PAGE) break;
      }
      return rows;
    },
    // Every record of one kind (small kinds only: pages, booking settings).
    async list(kind) {
      const r = await req(`?${O}kind=eq.${encodeURIComponent(kind)}&select=id,data`);
      return (await r.json()).map((x) => ({ kind, id: x.id, data: x.data }));
    },
    // Which of these ids already exist (to spot brand-new records in a save).
    async ids(kind, ids) {
      if (!ids.length) return new Set();
      const list = ids.map((i) => '"' + String(i).replace(/["\\]/g, '') + '"').join(',');
      const r = await req(`?${O}kind=eq.${encodeURIComponent(kind)}&id=in.(${encodeURIComponent(list)})&select=id`);
      return new Set((await r.json()).map((x) => x.id));
    },
    // One record plus its updated_at, for safe read-modify-write.
    async get(kind, id) {
      const r = await req(`?${O}kind=eq.${encodeURIComponent(kind)}&id=eq.${encodeURIComponent(id)}&select=data,updated_at`);
      const rows = await r.json();
      return rows[0] || null;
    },
    // Writes only if nobody changed the record since `stamp` (returns false on conflict).
    async replaceIf(kind, id, data, stamp, by) {
      const r = await req(`?${O}kind=eq.${encodeURIComponent(kind)}&id=eq.${encodeURIComponent(id)}&updated_at=eq.${encodeURIComponent(stamp)}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ data, updated_at: new Date().toISOString(), updated_by: by }) });
      return (await r.json()).length === 1;
    },
    async count() {
      await req('?select=id&limit=1');
      return true;
    },
    async upsert(records, by) {
      for (let i = 0; i < records.length; i += 500) {
        const chunk = records.slice(i, i + 500).map((x) => ({ org, kind: x.kind, id: x.id, data: x.data, updated_at: new Date().toISOString(), updated_by: by }));
        await req('?on_conflict=org,kind,id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(chunk) });
      }
    },
    async remove(records) {
      const byKind = {};
      for (const x of records) (byKind[x.kind] ||= []).push(x.id);
      for (const [kind, ids] of Object.entries(byKind)) {
        for (let i = 0; i < ids.length; i += 200) {
          const list = ids.slice(i, i + 200).map((id) => '"' + String(id).replace(/["\\]/g, '') + '"').join(',');
          await req(`?${O}kind=eq.${encodeURIComponent(kind)}&id=in.(${encodeURIComponent(list)})`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
        }
      }
    },
    // Deletes every row this company has (used when a company is deleted).
    async removeAll() {
      if (org === 'main') throw new Error('Refusing to delete the main company');
      await req('?' + O.slice(0, -1), { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
    },
    // Row count, for the Platform page (no data leaves this function).
    async size() {
      const r = await req('?' + O + 'select=id&limit=1', { headers: { Prefer: 'count=exact' } });
      return Number((r.headers.get('content-range') || '').split('/')[1]) || 0;
    },
  };
}

const validId = (id) => typeof id === 'string' && id.length > 0 && id.length <= 100 && /^[\w.-]+$/.test(id);
export function clean(list, needData) {
  if (!Array.isArray(list)) return [];
  return list.filter((x) => x && KINDS.includes(x.kind) && validId(x.id) && (!needData || (x.data && typeof x.data === 'object')));
}
