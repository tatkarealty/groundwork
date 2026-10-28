export const DAY = 864e5;
export const iso = (t) => new Date(t).toISOString();
export const daysAgo = (n) => iso(Date.now() - n * DAY);
export const daysFrom = (n) => iso(Date.now() + n * DAY);
export const uid = (p) => p + Math.random().toString(36).slice(2, 9);

export const RES_STAGES = ['Lead', 'Nurture', 'Active', 'Under Contract', 'Closed'];
export const STAGE_HINT = {
  Lead: 'New, not yet talked to',
  Nurture: 'Talked to, not ready yet',
  Active: 'Showing or listed',
  'Under Contract': 'In escrow',
  Closed: 'Funded and recorded',
};
export const SOURCES = ['Zillow', 'Realtor.com', 'Website', 'AZ Flat List', 'Open House', 'Referral', 'Sphere', 'Sign Call', 'Facebook'];
export const TASK_TYPES = ['Call', 'Text', 'Email', 'Showing', 'Follow-up', 'Paperwork'];

export function money(v) {
  if (v == null || v === '' || isNaN(v)) return '—';
  v = Number(v);
  if (v >= 1e6) return '$' + (v / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M';
  if (v >= 1e3) return '$' + Math.round(v / 1e3) + 'K';
  return '$' + Math.round(v);
}
export const moneyFull = (v) => (v == null || v === '' ? '—' : '$' + Math.round(Number(v)).toLocaleString('en-US'));

export function startOfDay(t = Date.now()) { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
export function dayDiff(isoStr) { return Math.round((startOfDay(new Date(isoStr)) - startOfDay()) / DAY); }

export function ago(isoStr) {
  if (!isoStr) return 'Never';
  const d = -dayDiff(isoStr);
  if (d <= 0) return 'Today';
  if (d === 1) return 'Yesterday';
  if (d < 14) return d + 'd ago';
  if (d < 60) return Math.round(d / 7) + 'w ago';
  return Math.round(d / 30) + 'mo ago';
}
export function due(isoStr) {
  const d = dayDiff(isoStr);
  if (d < 0) return d === -1 ? 'Yesterday' : -d + 'd overdue';
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d < 7) return new Date(isoStr).toLocaleDateString('en-US', { weekday: 'short' });
  return shortDate(isoStr);
}
export const shortDate = (s) => new Date(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
export const dateInput = (s) => { const d = new Date(s); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
export const fromDateInput = (v) => { const [y, m, d] = v.split('-').map(Number); return iso(new Date(y, m - 1, d, 9)); };

export const fullName = (c) => (c ? (c.first + ' ' + (c.last || '')).trim() : '');
export const initials = (c) => ((c.first || '?')[0] + ((c.last || '')[0] || '')).toUpperCase();
export const phoneFmt = (p) => { const d = (p || '').replace(/\D/g, ''); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : p || ''; };
export const daysSince = (s) => (s ? -dayDiff(s) : Infinity);
