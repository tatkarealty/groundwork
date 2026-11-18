import { shiftToWorkday, offReason } from './workdays.js';
import { makeSeed, emptyState } from './seed.js';
import { migrateState } from './records.js';
import { TX_TYPES, DATE_LABELS } from './txdata.js';
import { uid, iso, DAY, fill } from './lib.js';

// Data lives in this browser for now. The next phase swaps this file for a real
// database (Supabase) so data syncs across devices and agents.
const KEY = 'groundwork:v2';
export function loadState() {
  try { const raw = localStorage.getItem(KEY); if (raw) { const s = JSON.parse(raw); if (s.version === 2) return migrateState(s); } } catch (e) {}
  return makeSeed();
}
export function saveState(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
export function clearSaved() { try { localStorage.removeItem(KEY); } catch (e) {} }

const COMM = ['call', 'text', 'email', 'appt'];
export const act = (contactId, type, body, x = {}) => ({ id: uid('a'), contactId, type, body, at: iso(Date.now()), by: 'u1', ...x });
const mapC = (s, id, f) => ({ ...s, contacts: s.contacts.map((c) => (c.id === id ? f(c) : c)) });

function addActivity(s, a) {
  let out = { ...s, activities: [a, ...s.activities] };
  if (COMM.includes(a.type)) out = mapC(out, a.contactId, (c) => ({ ...c, lastComm: a.at, ...(a.dir === 'in' ? { unread: true } : {}) }));
  // An inbound reply pauses action plans set to pause on reply.
  if (a.dir === 'in' && (a.type === 'text' || a.type === 'email')) {
    const c = out.contacts.find((x) => x.id === a.contactId);
    const pausing = (c?.runs || []).filter((r) => r.status === 'running' && out.plans.find((p) => p.id === r.planId)?.pauseOnReply);
    if (pausing.length) {
      const ids = pausing.map((r) => r.id);
      out = mapC(out, a.contactId, (x) => ({ ...x, runs: x.runs.map((r) => (ids.includes(r.id) ? { ...r, status: 'paused' } : r)) }));
      out.tasks = out.tasks.filter((t) => t.done || !ids.includes(t.runId));
      out.activities = [act(a.contactId, 'plan', 'Action plan paused — they replied', { by: null }), ...out.activities];
    }
  }
  return out;
}

function applyPlan(s, contactId, planId) {
  const plan = s.plans.find((p) => p.id === planId);
  const c = s.contacts.find((x) => x.id === contactId);
  if (!plan || !c) return s;
  const runId = uid('r');
  const start = Date.now();
  const agent = s.users.find((u) => u.id === c.agentId);
  const tasks = plan.steps.map((st) => {
    let d = new Date(start + st.day * DAY); if (st.day > 0) d.setHours(9, 0, 0, 0);
    // Later steps you do by hand land on business days; automatic emails go out as scheduled.
    if (st.day > 0 && !(st.auto && st.type === 'Email')) d = shiftToWorkday(d, 1);
    return { id: uid('t'), title: st.title, type: st.type, due: iso(d), contactId, done: false, agentId: c.agentId, runId, body: fill(st.body, c, agent), subject: st.subject ? fill(st.subject, c, agent) : st.subject, ...(st.auto && st.type === 'Email' ? { auto: true } : {}) };
  });
  let out = mapC(s, contactId, (x) => ({ ...x, runs: [...(x.runs || []), { id: runId, planId, started: iso(start), status: 'running' }] }));
  out = { ...out, tasks: [...tasks, ...out.tasks] };
  return addActivity(out, act(contactId, 'plan', 'Action plan started: ' + plan.name, { by: null }));
}

function setStage(s, id, stage) {
  const c = s.contacts.find((x) => x.id === id);
  if (!c || c.stage === stage) return s;
  return addActivity(mapC(s, id, (x) => ({ ...x, stage })), act(id, 'stage', `Stage changed: ${c.stage} → ${stage}`));
}

export function reducer(s, a) {
  switch (a.type) {
    case 'contact/add': {
      const rule = s.leadFlow.find((r) => r.source === a.contact.source);
      const contact = { runs: [], unread: false, ...a.contact, agentId: a.contact.agentId || rule?.agentId || s.me };
      let out = { ...s, contacts: [contact, ...s.contacts] };
      out = addActivity(out, act(contact.id, 'lead', `New lead — source: ${contact.source}${rule ? ' · routed to ' + (s.users.find((u) => u.id === contact.agentId)?.name || '') : ''}`, { by: null }));
      if (a.note) out = addActivity(out, act(contact.id, a.noteType || 'note', a.note, a.noteBy !== undefined ? { by: a.noteBy } : {}));
      const planId = a.planId === undefined ? rule?.planId : a.planId;
      if (planId) out = applyPlan(out, contact.id, planId);
      else out.tasks = [{ id: uid('t'), title: 'First call', type: 'Call', due: iso(Date.now()), contactId: contact.id, done: false, agentId: contact.agentId }, ...out.tasks];
      return out;
    }
    case 'contact/update': {
      let out = s;
      const { stage, ...rest } = a.patch;
      if ('timeframe' in rest) rest.timeframeAt = rest.timeframe ? iso(Date.now()) : null;
      if (stage) out = setStage(out, a.id, stage);
      return mapC(out, a.id, (c) => ({ ...c, ...rest }));
    }
    case 'tx/save': {
      // Save the transaction file and keep one task per key date in step with it.
      const prev = (s.transactions || []).find((t) => t.id === a.tx.id);
      const tx = { ...a.tx, updated: iso(Date.now()) };
      const log = a.log ? [...(tx.log || []), { at: iso(Date.now()), by: a.by || null, text: a.log }] : tx.log;
      const saved = { ...tx, log };
      let tasks = s.tasks;
      const keys = TX_TYPES[saved.type]?.dates || [];
      for (const k of keys) {
        const tid = 'txd-' + saved.id + '-' + k;
        const existing = tasks.find((t) => t.id === tid);
        const d = saved.dates?.[k];
        if (!d) { if (existing && !existing.done) tasks = tasks.filter((t) => t.id !== tid); continue; }
        if (k === 'acceptance' || k === 'listed') continue; // past milestones, not to-dos
        const [y, m, dd] = d.split('-').map(Number);
        // A deadline on a weekend or holiday is worked the business day before.
        const day = new Date(y, m - 1, dd, 9);
        const work = shiftToWorkday(day, -1);
        const due = iso(work);
        const moved = work.getTime() !== day.getTime() ? ` (deadline ${offReason(day)} ${m}/${dd})` : '';
        const task = { id: tid, title: `${DATE_LABELS[k]} — ${saved.name}${moved}`, type: 'Paperwork', due, contactId: saved.contactId || null, done: existing?.done || false, agentId: saved.agentId, txId: saved.id };
        tasks = existing ? tasks.map((t) => (t.id === tid ? { ...existing, ...task, doneAt: existing.doneAt } : t)) : [task, ...tasks];
      }
      let out = { ...s, tasks, transactions: prev ? s.transactions.map((t) => (t.id === saved.id ? saved : t)) : [saved, ...(s.transactions || [])] };
      if (!prev && saved.contactId) out = addActivity(out, act(saved.contactId, 'deal', `Transaction file opened: ${saved.name} (${TX_TYPES[saved.type]?.name})`));
      // Keep the person's stage in step with the file: accepted -> Under Contract, closed -> Closed.
      const person = saved.contactId && out.contacts.find((c) => c.id === saved.contactId);
      if (person && saved.side !== 'com') {
        const nowClosed = saved.status === 'Closed' && prev?.status !== 'Closed';
        const nowAccepted = saved.dates?.acceptance && !prev?.dates?.acceptance && saved.status === 'Open';
        const stage = nowClosed ? 'Closed' : nowAccepted && !['Under Contract', 'Closed'].includes(person.stage) ? 'Under Contract' : null;
        if (stage && person.stage !== stage) out = setStage(out, person.id, stage);
      }
      return out;
    }
    case 'rec/merge': {
      const list = s[a.kind] || [];
      return { ...s, [a.kind]: list.some((e) => e.id === a.rec.id) ? list.map((e) => (e.id === a.rec.id ? a.rec : e)) : [...list, a.rec] };
    }
    case 'mail/settings': return { ...s, mailSettings: a.settings };
    case 'env/merge': {
      const list = s.envelopes || [];
      return { ...s, envelopes: list.some((e) => e.id === a.envelope.id) ? list.map((e) => (e.id === a.envelope.id ? a.envelope : e)) : [...list, a.envelope] };
    }
    case 'rr/merge': {
      const list = s.reviewreqs || [];
      return { ...s, reviewreqs: list.some((e) => e.id === a.req.id) ? list.map((e) => (e.id === a.req.id ? a.req : e)) : [...list, a.req] };
    }
    case 'tx/purge': {
      // Drop what the server already deleted (transaction file, its documents, signing requests, date tasks).
      const k = new Set(a.removed.map((x) => x.kind + ':' + x.id));
      const keep = (kind) => (x) => !k.has(kind + ':' + x.id);
      let out = { ...s, transactions: (s.transactions || []).filter(keep('transactions')), docs: (s.docs || []).filter(keep('docs')), envelopes: (s.envelopes || []).filter(keep('envelopes')), tasks: s.tasks.filter(keep('tasks')), deals: s.deals.filter(keep('deals')) };
      if (a.note) out = { ...out, activities: [a.note, ...out.activities] };
      return out;
    }
    case 'doc/merge': {
      const docs = s.docs || [];
      return { ...s, docs: docs.some((d) => d.id === a.doc.id) ? docs.map((d) => (d.id === a.doc.id ? a.doc : d)) : [...docs, a.doc] };
    }
    case 'contact/delete': {
      const keep = (x) => x.contactId !== a.id;
      return { ...s, contacts: s.contacts.filter((c) => c.id !== a.id), tasks: s.tasks.filter(keep), appts: s.appts.filter(keep), activities: s.activities.filter(keep), deals: s.deals.filter(keep) };
    }
    case 'contact/read': return mapC(s, a.id, (c) => ({ ...c, unread: false }));
    case 'bulk': {
      let out = s;
      for (const id of a.ids) {
        if (a.stage) out = setStage(out, id, a.stage);
        if (a.agentId) out = mapC(out, id, (c) => ({ ...c, agentId: a.agentId }));
        if (a.tag) out = mapC(out, id, (c) => (c.tags.includes(a.tag) ? c : { ...c, tags: [...c.tags, a.tag] }));
        if (a.planId) out = applyPlan(out, id, a.planId);
      }
      return out;
    }
    case 'activity/add': return addActivity(s, a.activity);
    case 'plan/apply': return applyPlan(s, a.contactId, a.planId);
    case 'plan/stop': {
      let out = mapC(s, a.contactId, (c) => ({ ...c, runs: c.runs.map((r) => (r.id === a.runId ? { ...r, status: 'stopped' } : r)) }));
      out = { ...out, tasks: out.tasks.filter((t) => t.done || t.runId !== a.runId) };
      return addActivity(out, act(a.contactId, 'plan', 'Action plan stopped'));
    }
    case 'plan/save': return { ...s, plans: s.plans.some((p) => p.id === a.plan.id) ? s.plans.map((p) => (p.id === a.plan.id ? a.plan : p)) : [...s.plans, a.plan] };
    case 'plan/delete': return { ...s, plans: s.plans.filter((p) => p.id !== a.id), leadFlow: s.leadFlow.map((r) => (r.planId === a.id ? { ...r, planId: '' } : r)) };
    case 'template/save': return { ...s, templates: s.templates.some((t) => t.id === a.template.id) ? s.templates.map((t) => (t.id === a.template.id ? a.template : t)) : [...s.templates, a.template] };
    case 'template/delete': return { ...s, templates: s.templates.filter((t) => t.id !== a.id) };
    case 'leadflow/save': return { ...s, leadFlow: a.rules };
    case 'list/save': return { ...s, lists: [...s.lists.filter((l) => l.id !== a.list.id), a.list] };
    case 'list/delete': return { ...s, lists: s.lists.filter((l) => l.id !== a.id) };
    case 'user/add': return { ...s, users: [...s.users, a.user] };
    case 'user/update': return { ...s, users: s.users.map((u) => (u.id === a.id ? { ...u, ...a.patch } : u)) };
    case 'me/sync': {
      // Match the signed-in login to a team member in this browser's data.
      const email = a.account.email.toLowerCase();
      const found = s.users.find((u) => (u.email || '').toLowerCase() === email);
      const role = { owner: 'Broker / Owner', lead: 'Team lead' }[a.account.role] || 'Agent';
      const team = a.account.team || null;
      if (found) {
        const fresh = found.role !== role || (found.team || null) !== team ? { ...s, users: s.users.map((u) => (u.id === found.id ? { ...u, role, team } : u)) } : s;
        return found.id === fresh.me ? fresh : { ...fresh, me: found.id };
      }
      const user = { id: uid('u'), name: a.account.name, email, role, team };
      return { ...s, users: [...s.users, user], me: user.id };
    }

    case 'deal/add': return addActivity({ ...s, deals: [a.deal, ...s.deals] }, act(a.deal.contactId, 'deal', `Deal created: ${a.deal.name} — ${a.deal.stage}`));
    case 'deal/update': {
      const old = s.deals.find((d) => d.id === a.id);
      if (!old) return s;
      const patch = { ...a.patch };
      let out = s;
      if (patch.stage && patch.stage !== old.stage) {
        patch.stageSince = iso(Date.now());
        if (patch.stage === 'Closed' && !old.closeDate) patch.closeDate = iso(Date.now());
        out = addActivity(out, act(old.contactId, 'deal', `${old.name}: ${old.stage} → ${patch.stage}`));
        // Keep the person's stage in step with the deal.
        const personStage = { Pending: 'Under Contract', Closed: 'Closed', Listed: 'Active Listing', 'Buyer Contract': 'Touring Homes', Offer: old.pipeline === 'buyers' ? 'Writing Offers' : null }[patch.stage];
        if (personStage) out = setStage(out, old.contactId, personStage);
      }
      return { ...out, deals: out.deals.map((d) => (d.id === a.id ? { ...d, ...patch } : d)) };
    }
    case 'deal/delete': return { ...s, deals: s.deals.filter((d) => d.id !== a.id) };

    case 'task/save': return { ...s, tasks: s.tasks.some((t) => t.id === a.task.id) ? s.tasks.map((t) => (t.id === a.task.id ? a.task : t)) : [a.task, ...s.tasks] };
    case 'task/delete': return { ...s, tasks: s.tasks.filter((t) => t.id !== a.id) };
    case 'task/toggle': {
      const t = s.tasks.find((x) => x.id === a.id);
      const done = !t.done;
      let out = { ...s, tasks: s.tasks.map((x) => (x.id === a.id ? { ...x, done, doneAt: done ? iso(Date.now()) : null } : x)) };
      if (done && t.contactId && (t.type === 'Text' || t.type === 'Email')) {
        out = addActivity(out, act(t.contactId, t.type.toLowerCase(), t.body || t.title, { dir: 'out', subject: t.subject, by: t.agentId }));
      }
      return out;
    }

    case 'appt/save': {
      const isNew = !s.appts.some((x) => x.id === a.appt.id);
      let out = { ...s, appts: isNew ? [a.appt, ...s.appts] : s.appts.map((x) => (x.id === a.appt.id ? a.appt : x)) };
      if (isNew && a.appt.contactId) out = addActivity(out, act(a.appt.contactId, 'appt', `Appointment set: ${a.appt.title}`, { when: a.appt.start }));
      return out;
    }
    case 'appt/delete': return { ...s, appts: s.appts.filter((x) => x.id !== a.id) };

    // Lead capture pages and booking links (public pages built from these settings).
    case 'leadpage/save': { const list = s.leadpages || []; return { ...s, leadpages: list.some((x) => x.id === a.page.id) ? list.map((x) => (x.id === a.page.id ? a.page : x)) : [a.page, ...list] }; }
    case 'leadpage/delete': return { ...s, leadpages: (s.leadpages || []).filter((x) => x.id !== a.id) };
    case 'booking/save': { const list = s.bookings || []; return { ...s, bookings: list.some((x) => x.id === a.booking.id) ? list.map((x) => (x.id === a.booking.id ? a.booking : x)) : [a.booking, ...list] }; }

    case 'import': {
      let out = s;
      for (const c of a.contacts) out = { ...out, contacts: [c, ...out.contacts], activities: [act(c.id, 'lead', 'Imported from CSV', { by: null }), ...out.activities] };
      return out;
    }
    case 'remote/load': {
      const d = migrateState(a.data);
      const me = d.users.some((u) => u.id === s.me) ? s.me : (d.users[0]?.id || s.me);
      return { ...s, ...d, plans: d.plans.length ? d.plans : s.plans, templates: d.templates, sample: false, me };
    }
    case 'replace': return a.state;
    case 'sample/add': {
      // Adds the made-up sample records next to real data. Every one is tagged so it can be removed later.
      const seed = makeSeed();
      const P = 'sx-';
      const id = (x) => (x ? P + x : x);
      const who = (u) => (u === 'u1' ? s.me : u ? P + u : u);
      const tag = (x) => ({ ...x, sample: true });
      const clean = reducer(s, { type: 'sample/remove' });
      return {
        ...clean,
        users: [...clean.users, ...seed.users.filter((u) => u.id !== 'u1').map((u) => tag({ ...u, id: id(u.id) }))],
        contacts: [...seed.contacts.map((c) => tag({ ...c, id: id(c.id), agentId: who(c.agentId), runs: (c.runs || []).map((r) => ({ ...r, id: id(r.id) })) })), ...clean.contacts],
        deals: [...seed.deals.map((d) => tag({ ...d, id: id(d.id), contactId: id(d.contactId), agentId: who(d.agentId) })), ...clean.deals],
        tasks: [...seed.tasks.map((t) => tag({ ...t, id: id(t.id), contactId: id(t.contactId), runId: id(t.runId), agentId: who(t.agentId) })), ...clean.tasks],
        appts: [...seed.appts.map((a) => tag({ ...a, id: id(a.id), contactId: id(a.contactId), agentId: who(a.agentId) })), ...clean.appts],
        activities: [...seed.activities.map((a) => tag({ ...a, id: id(a.id), contactId: id(a.contactId), by: who(a.by) })), ...clean.activities],
      };
    }
    case 'sample/remove': {
      const keep = (list) => (list || []).filter((x) => !x.sample);
      return { ...s, users: keep(s.users), contacts: keep(s.contacts), deals: keep(s.deals), tasks: keep(s.tasks), appts: keep(s.appts), activities: keep(s.activities) };
    }
    case 'reset': return makeSeed();
    case 'clear': return emptyState();
    default: return s;
  }
}
