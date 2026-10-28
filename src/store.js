import { makeSeed, emptyState } from './seed.js';
import { uid, iso } from './lib.js';

// Data lives in this browser for now. The next phase swaps this file for a real
// database (Supabase) so data syncs across devices and agents.
const KEY = 'groundwork:v1';

export function loadState() {
  try { const raw = localStorage.getItem(KEY); if (raw) return JSON.parse(raw); } catch (e) {}
  return makeSeed();
}
export function saveState(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }

const TOUCH = ['call', 'text', 'email', 'meeting'];
const act = (contactId, type, body) => ({ id: uid('a'), contactId, type, body, at: iso(Date.now()) });

export function reducer(s, a) {
  switch (a.type) {
    case 'contact/add': {
      const { contact, deal } = a;
      const out = { ...s, contacts: [contact, ...s.contacts], activities: [act(contact.id, 'lead', `Added — source: ${contact.source}`), ...s.activities] };
      if (deal) out.deals = [deal, ...s.deals];
      return out;
    }
    case 'contact/update':
      return { ...s, contacts: s.contacts.map((c) => (c.id === a.id ? { ...c, ...a.patch } : c)) };
    case 'deal/add':
      return { ...s, deals: [a.deal, ...s.deals], activities: [act(a.deal.contactId, 'stage', `New ${a.deal.kind.toLowerCase()} deal — ${a.deal.stage}`), ...s.activities] };
    case 'deal/update': {
      const old = s.deals.find((d) => d.id === a.id);
      if (!old) return s;
      const patch = { ...a.patch };
      let activities = s.activities;
      if (patch.stage && patch.stage !== old.stage) {
        patch.stageSince = iso(Date.now());
        if (patch.stage === 'Closed' && !old.closeDate) patch.closeDate = iso(Date.now());
        activities = [act(old.contactId, 'stage', `Moved to ${patch.stage}`), ...activities];
      }
      return { ...s, activities, deals: s.deals.map((d) => (d.id === a.id ? { ...d, ...patch } : d)) };
    }
    case 'deal/delete':
      return { ...s, deals: s.deals.filter((d) => d.id !== a.id) };
    case 'task/add':
      return { ...s, tasks: [a.task, ...s.tasks] };
    case 'task/toggle': {
      const t = s.tasks.find((x) => x.id === a.id);
      const nowDone = !t.done;
      let out = { ...s, tasks: s.tasks.map((x) => (x.id === a.id ? { ...x, done: nowDone, doneAt: nowDone ? iso(Date.now()) : null } : x)) };
      if (nowDone && t.contactId && ['Call', 'Text', 'Email', 'Showing'].includes(t.type)) {
        const type = { Call: 'call', Text: 'text', Email: 'email', Showing: 'meeting' }[t.type];
        out = reducer(out, { type: 'activity/add', activity: act(t.contactId, type, `Completed: ${t.title}`) });
      }
      return out;
    }
    case 'task/delete':
      return { ...s, tasks: s.tasks.filter((t) => t.id !== a.id) };
    case 'activity/add': {
      const contacts = TOUCH.includes(a.activity.type)
        ? s.contacts.map((c) => (c.id === a.activity.contactId ? { ...c, lastContact: a.activity.at } : c))
        : s.contacts;
      return { ...s, contacts, activities: [a.activity, ...s.activities] };
    }
    case 'reset': return makeSeed();
    case 'clear': return emptyState();
    default: return s;
  }
}

export { act };
