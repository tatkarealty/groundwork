import { daysSince, dayDiff } from './lib.js';

export const Ctx = React.createContext(null);
export const useApp = () => React.useContext(Ctx);
export const go = (h) => { location.hash = h; };

export const openTasks = (s, id) => s.tasks.filter((t) => !t.done && t.contactId === id).sort((a, b) => a.due.localeCompare(b.due));
export const userName = (s, id) => s.users.find((u) => u.id === id)?.name || 'Unassigned';
export const contactOf = (s, id) => s.contacts.find((c) => c.id === id);

const live = (c) => c.stage !== 'Trash';
const working = (c) => !['Closed', 'Past Client', 'Sphere', 'Trash'].includes(c.stage);

export const SMART = [
  { id: 'all', label: 'All People', test: (c) => live(c) },
  { id: 'new', label: 'New Leads', hint: 'Lead stage, never contacted', test: (c) => c.stage === 'Lead' && !c.lastComm },
  { id: 'hot', label: 'Hot Prospects', test: (c) => c.stage === 'Hot Prospect' },
  { id: 'active', label: 'Active Clients', test: (c) => c.stage === 'Active Client' },
  { id: 'pending', label: 'Pending', test: (c) => c.stage === 'Pending' },
  { id: 'nurture', label: 'Nurture & Prospects', test: (c) => c.stage === 'Nurture' || c.stage === 'Prospect' },
  { id: 'cold', label: 'No contact 30+ days', test: (c) => working(c) && c.lastComm && daysSince(c.lastComm) >= 30 },
  { id: 'notask', label: 'No next task', test: (c, s) => working(c) && !s.tasks.some((t) => !t.done && t.contactId === c.id) },
  { id: 'mine', label: 'Assigned to me', test: (c, s) => live(c) && c.agentId === s.me },
  { id: 'past', label: 'Past Clients & Sphere', test: (c) => ['Closed', 'Past Client', 'Sphere'].includes(c.stage) },
  { id: 'trash', label: 'Trash', test: (c) => c.stage === 'Trash' },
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
