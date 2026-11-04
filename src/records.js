// Converting between app state and database rows. Pure, so the server can use it too.
export const COLS = ['contacts', 'deals', 'tasks', 'appts', 'activities', 'plans', 'templates', 'lists', 'users'];

export function toRecords(s) {
  const out = [];
  for (const k of COLS) for (const x of s[k] || []) out.push({ kind: k, id: x.id, data: x });
  out.push({ kind: 'settings', id: 'leadFlow', data: { rules: s.leadFlow || [] } });
  return out;
}
export function fromRecords(rows) {
  const out = { leadFlow: [] };
  for (const k of COLS) out[k] = [];
  for (const r of rows) {
    if (r.kind === 'settings') { if (r.id === 'leadFlow') out.leadFlow = r.data.rules || []; }
    else if (out[r.kind]) out[r.kind].push(r.data);
  }
  out.contacts.sort((a, b) => (b.created || '').localeCompare(a.created || ''));
  out.activities.sort((a, b) => (b.at || '').localeCompare(a.at || ''));
  return out;
}
export function diff(prev, next) {
  const upserts = [], deletes = [];
  for (const k of COLS) {
    const before = new Map((prev[k] || []).map((x) => [x.id, x]));
    const now = new Set();
    for (const x of next[k] || []) { now.add(x.id); if (before.get(x.id) !== x) upserts.push({ kind: k, id: x.id, data: x }); }
    for (const id of before.keys()) if (!now.has(id)) deletes.push({ kind: k, id });
  }
  if (prev.leadFlow !== next.leadFlow) upserts.push({ kind: 'settings', id: 'leadFlow', data: { rules: next.leadFlow || [] } });
  return { upserts, deletes };
}

