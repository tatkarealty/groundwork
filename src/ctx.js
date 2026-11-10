import { daysSince, dayDiff } from './lib.js';

export const Ctx = React.createContext(null);
export const useApp = () => React.useContext(Ctx);
export const go = (h) => { location.hash = h; };

export const openTasks = (s, id) => s.tasks.filter((t) => !t.done && t.contactId === id).sort((a, b) => a.due.localeCompare(b.due));
export const userName = (s, id) => s.users.find((u) => u.id === id)?.name || 'Unassigned';
export const contactOf = (s, id) => s.contacts.find((c) => c.id === id);

const live = (c) => c.stage !== 'Trash';
const working = (c) => !['Closed', 'Trash'].includes(c.stage);

// Hours since a timestamp; never = Infinity, so "more than X ago" includes people never contacted.
const H = 36e5;
const hoursSince = (t) => (t ? (Date.now() - new Date(t)) / H : Infinity);
const commMoreThan = (c, hours) => hoursSince(c.lastComm) > hours;
const createdWithin = (c, days) => hoursSince(c.created) < days * 24;
const stageIn = (c, list) => list.includes(c.stage);
const EARLY = ['Lead', 'Reaching Out', 'Connected'];
const IMPORTANT_TAGS = ['important', 'important smart list', 'zillow smart list'];

// Last time the person did something themselves (new inquiry, a reply).
const activityCache = new WeakMap();
export function lastActivity(s, id) {
  let m = activityCache.get(s.activities);
  if (!m) {
    m = new Map();
    for (const a of s.activities) if (a.type === 'lead' || a.dir === 'in') { const p = m.get(a.contactId); if (!p || a.at > p) m.set(a.contactId, a.at); }
    activityCache.set(s.activities, m);
  }
  return m.get(id) || null;
}
// Timeframe end date: when the timeframe was set plus its upper bound.
const MONTHS = { '0-3 Months': 3, '3-6 Months': 6, '6-12 Months': 12 };
function timeframePastDays(c) {
  const m = MONTHS[c.timeframe];
  if (!m || !c.timeframeAt) return -Infinity;
  const end = new Date(c.timeframeAt); end.setMonth(end.getMonth() + m);
  return (Date.now() - end) / 864e5;
}

// Who reviews transaction documents: the broker (except outside-brokerage teams, who review
// their own) and team leads (for their team, which is all they can see).
export const canReview = (account) => !account || account.role === 'owner' || account.role === 'lead';
export function reviewQueue(s, account, external = []) {
  const subs = (s.docs || []).filter((d) => d.status === 'submitted');
  if (!canReview(account)) return [];
  if (account?.role === 'owner' && external.length) return subs.filter((d) => !external.includes((s.transactions || []).find((t) => t.id === d.txId)?.agentId));
  return subs;
}

// A related person's email/phone: what was typed here, or from their own profile if linked.
export const relInfo = (s, r) => {
  const p = r.contactId ? s.contacts.find((x) => x.id === r.contactId) : null;
  return { name: r.name, email: r.email || p?.emails?.[0]?.v || '', phone: r.phone || p?.phones?.[0]?.v || '' };
};

// ---- Deals and transaction files share one set of numbers ----
// Once a deal has a transaction file, its price, commission, close date and (after acceptance)
// stage come from the file. Buyer and listing files without a deal show up on the board on
// their own, so nothing has to be entered twice.
const noonIso = (ymd) => { if (!ymd) return null; const [y, m, d] = ymd.split('-').map(Number); return new Date(y, m - 1, d, 12).toISOString(); };
const txStage = (t, fallback) => (t.status === 'Closed' ? 'Closed' : t.dates?.acceptance ? 'Pending' : fallback);
const TX_PIPE = { buyer: 'buyers', listing: 'sellers', lease: 'leases', comsale: 'commercial', comlease: 'commercial' };
export function allDeals(s, { commercial = false } = {}) {
  const txs = (s.transactions || []).filter((t) => t.status !== 'Cancelled');
  const byDeal = new Map(txs.filter((t) => t.dealId).map((t) => [t.dealId, t]));
  const linked = s.deals.map((d) => {
    const t = byDeal.get(d.id);
    if (!t) return d;
    const stage = txStage(t, d.stage === 'Pending' || d.stage === 'Closed' ? (d.pipeline === 'sellers' ? 'Listed' : 'Offer') : d.stage);
    return { ...d, price: t.details?.price ?? d.price, commissionPct: t.details?.commissionPct ?? d.commissionPct, closeDate: noonIso(t.dates?.coe) || d.closeDate, stage, stageSince: stage === d.stage ? d.stageSince : noonIso(stage === 'Closed' ? t.dates?.coe : t.dates?.acceptance) || d.stageSince, txId: t.id, fromTx: stage === 'Pending' || stage === 'Closed' };
  });
  const dealIds = new Set(s.deals.map((d) => d.id));
  const virtual = txs.filter((t) => !(t.dealId && dealIds.has(t.dealId)) && (commercial || ['buyer', 'listing'].includes(t.type))).map((t) => {
    const stage = txStage(t, t.type === 'listing' ? 'Listed' : t.type === 'buyer' ? 'Offer' : 'Open');
    return { id: 'tx:' + t.id, virtual: true, fromTx: true, txId: t.id, pipeline: TX_PIPE[t.type], name: t.name, contactId: t.contactId, agentId: t.agentId, price: t.details?.price ?? null, commissionPct: t.details?.commissionPct ?? null, closeDate: noonIso(t.dates?.coe), stage, stageSince: noonIso(stage === 'Closed' ? t.dates?.coe : t.dates?.acceptance) || t.created, created: t.created };
  });
  return [...linked, ...virtual];
}
export const gciOf = (d) => (d.price || 0) * (d.commissionPct || 0) / 100;

export const SMART = [
  { id: 'all', label: 'All People', icon: '', test: (c) => live(c) },
  { id: 'important', group: 'smart', icon: '‼️', label: 'Hot right now',
    desc: 'People tagged “Important” who are engaging today. Work this list first thing every day.',
    test: (c, s) => c.tags.some((t) => IMPORTANT_TAGS.includes(t.toLowerCase())) && (hoursSince(c.lastComm) < 24 || hoursSince(lastActivity(s, c.id)) < 24 || !c.lastComm) },
  { id: 'qualify', group: 'smart', icon: '⚖️', label: 'New — not reached yet',
    desc: 'Leads from the last 10 days you haven’t had a real conversation with. Keep reaching out, and fill in their timeframe once you talk.',
    test: (c) => createdWithin(c, 11) && commMoreThan(c, 18) && stageIn(c, EARLY) },
  { id: 'revived', group: 'smart', icon: '👥', label: 'Back and active',
    desc: 'Older leads who did something in the past week (an inquiry, a reply, a form) but haven’t heard from you lately. Good moment to reconnect.',
    test: (c, s) => hoursSince(lastActivity(s, c.id)) < 7 * 24 && !createdWithin(c, 10) && commMoreThan(c, 7 * 24) && stageIn(c, [...EARLY, 'Nurture']) },
  { id: 'met', group: 'smart', icon: '📅', label: 'Met or appointment set',
    desc: 'People you’ve met or booked who haven’t heard from you in 6+ days. A weekly check-in keeps them warm.',
    test: (c) => stageIn(c, ['Met', 'Appointment Set']) && commMoreThan(c, 6 * 24) },
  { id: 'potential', group: 'smart', icon: '👀', label: 'Early leads to call',
    desc: 'Leads under 30 days old still in the first stages, not contacted in 5+ days. Call them.',
    test: (c) => stageIn(c, EARLY) && commMoreThan(c, 5 * 24) && createdWithin(c, 31) },
  { id: 'clients', group: 'smart', icon: '💼', label: 'Active clients',
    desc: 'Clients touring, writing offers or listed with you, not contacted in 5+ days. Touch base at least weekly.',
    test: (c) => commMoreThan(c, 5 * 24) && stageIn(c, ['Touring Homes', 'Writing Offers', 'Listing Agreement', 'Active Listing']) },
  { id: 'contract', group: 'smart', icon: '✍️', label: 'Under contract',
    desc: 'Everyone in escrow. Keep their transaction checklist moving.',
    test: (c) => c.stage === 'Under Contract' },
  { id: 'nurture-now', group: 'smart', icon: '🌿', label: 'Nurture · moving soon',
    desc: 'Nurture contacts planning to move within 3 months, not contacted in a week.',
    test: (c) => c.timeframe === '0-3 Months' && c.stage === 'Nurture' && commMoreThan(c, 7 * 24) },
  { id: 'nurture-3-12', group: 'smart', icon: '🌱', label: 'Nurture · 3–12 months',
    desc: 'Nurture contacts with a timeframe set, not contacted in about a month.',
    test: (c) => !!c.timeframe && c.stage === 'Nurture' && commMoreThan(c, 28 * 24) },
  { id: 'nurture-12', group: 'smart', icon: '🍃', label: 'Nurture · 12+ months or unsure',
    desc: 'Nurture contacts far out or without a timeframe, not contacted in about a month.',
    test: (c) => !['0-3 Months', '3-6 Months', '6-12 Months'].includes(c.timeframe) && c.stage === 'Nurture' && commMoreThan(c, 28 * 24) },
  { id: 'nurture-past', group: 'smart', icon: '🍀', label: 'Timeframe has passed',
    desc: 'Their move date came and went. Check in and update it.',
    test: (c) => live(c) && timeframePastDays(c) > 7 && commMoreThan(c, 28 * 24) },
  { id: 'past', group: 'smart', icon: '⏳', label: 'Past clients to check on',
    desc: 'Closed clients you haven’t talked to in 90+ days. A quarterly hello keeps referrals coming.',
    test: (c) => c.stage === 'Closed' && commMoreThan(c, 90 * 24) },
  { id: 'mine', group: 'more', icon: '', label: 'Assigned to me', test: (c, s) => live(c) && c.agentId === s.me },
  { id: 'notask', group: 'more', icon: '', label: 'No next task', test: (c, s) => working(c) && !s.tasks.some((t) => !t.done && t.contactId === c.id) },
  { id: 'trash', group: 'more', icon: '', label: 'Trash', test: (c) => c.stage === 'Trash' },
];

export const EMPTY_FILTERS = { stage: '', source: '', agentId: '', tag: '', last: '' };
export function passes(c, f, s) {
  if (f.stage && c.stage !== f.stage) return false;
  if (f.source && c.source !== f.source) return false;
  if (f.agentId && c.agentId !== f.agentId) return false;
  if (f.tag && !c.tags.includes(f.tag)) return false;
  if (f.last === 'never' && c.lastComm) return false;
  if (f.last && f.last !== 'never' && !(daysSince(c.lastComm) >= Number(f.last))) return false;
  if (!f.stage && c.stage === 'Trash') return false;
  return true;
}
export const listTest = (s, id) => {
  const sm = SMART.find((l) => l.id === id);
  if (sm) return (c) => sm.test(c, s);
  const cl = s.lists.find((l) => l.id === id);
  return cl ? (c) => passes(c, cl.filters, s) : () => true;
};

export const dueTone = (iso) => { const d = dayDiff(iso); return d < 0 ? ' late' : d === 0 ? ' today' : ''; };
