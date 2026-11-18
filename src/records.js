// Converting between app state and database rows. Pure, so the server can use it too.
// One-time upgrade of older stage names to Groundwork's own.
const STAGE_MAP = { Prospect: 'Connected', 'Hot Prospect': 'Appointment Set', 'Active Client': 'Touring Homes', Pending: 'Under Contract', 'Past Client': 'Closed', Sphere: 'Nurture', 'Attempted Contact': 'Reaching Out', 'Spoke with Customer': 'Connected', 'Met with Customer': 'Met', 'Showing Homes': 'Touring Homes', 'Submitting Offers': 'Writing Offers' };
const TF_MAP = { ASAP: '0-3 Months', '0–3 months': '0-3 Months', '3–6 months': '3-6 Months', '6–12 months': '6-12 Months', '12+ months': '12+ Months', 'Just looking': 'No Plans' };
const TAG_MAP = { important: 'Hot', 'important smart list': 'Hot', 'zillow smart list': 'Hot', 'past client': 'Past client' };
const DEAL_MAP = {
  buyers: { 'Buyer Consult': 'Buyer Contract', Showing: 'Buyer Contract', 'Offer Submitted': 'Offer', 'Under Contract': 'Pending' },
  sellers: { 'Listing Appointment': 'Listed', 'Pre-Listing': 'Listed', 'Active Listing': 'Listed', 'Under Contract': 'Pending' },
};
export function migrateState(s) {
  let changed = false;
  const contacts = (s.contacts || []).map((c) => {
    const stage = STAGE_MAP[c.stage], tf = TF_MAP[c.timeframe];
    // Older "important" tags (from Follow Up Boss) become the standard Hot tag.
    const oldTags = (c.tags || []).filter((t) => TAG_MAP[String(t).toLowerCase()] && TAG_MAP[String(t).toLowerCase()] !== t);
    if (!stage && !tf && !oldTags.length) return c;
    changed = true;
    const tags = oldTags.length ? [...new Set((c.tags || []).map((t) => TAG_MAP[String(t).toLowerCase()] || t))] : c.tags;
    return { ...c, tags, ...(stage ? { stage } : {}), ...(tf ? { timeframe: tf, timeframeAt: c.timeframeAt || c.created } : {}) };
  });
  const deals = (s.deals || []).map((d) => {
    const stage = DEAL_MAP[d.pipeline]?.[d.stage];
    if (!stage) return d;
    changed = true;
    return { ...d, stage };
  });
  return changed ? { ...s, contacts, deals } : s;
}

export const COLS = ['contacts', 'deals', 'tasks', 'appts', 'activities', 'plans', 'templates', 'lists', 'users', 'transactions', 'docs', 'envelopes', 'optouts', 'outbox', 'blasts', 'emailstats', 'emailoptouts', 'leadpages', 'bookings', 'reviewreqs'];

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
    if (r.kind === 'settings') { if (r.id === 'leadFlow') out.leadFlow = r.data.rules || []; else if (r.id === 'mail') out.mailSettings = r.data; }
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

