export const DAY = 864e5;
// True inside the Groundwork iPhone app (the Capacitor shell in mobile/).
export const isNativeApp = () => !!(typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.());
export const iso = (t) => new Date(t).toISOString();
export const daysAgo = (n) => iso(Date.now() - n * DAY);
export const daysFrom = (n) => iso(Date.now() + n * DAY);
export const uid = (p) => p + Math.random().toString(36).slice(2, 9);

// Person stages (where the relationship is). Deals have their own pipelines.
export const STAGES = ['Lead', 'Reaching Out', 'Connected', 'Appointment Set', 'Met', 'Touring Homes', 'Writing Offers', 'Listing Agreement', 'Active Listing', 'Under Contract', 'Closed', 'Nurture', 'Trash'];
export const STAGE_TONE = {
  Lead: 'good', 'Reaching Out': '', 'Connected': '', 'Appointment Set': 'blue', 'Met': 'blue',
  'Touring Homes': 'blue', 'Writing Offers': 'blue', 'Listing Agreement': 'blue', 'Active Listing': 'blue',
  'Under Contract': 'warn', Closed: 'solid', Nurture: '', Trash: 'dim',
};
export const TIMEFRAMES = ['0-3 Months', '3-6 Months', '6-12 Months', '12+ Months', 'No Plans'];
export const TIMEFRAME_MONTHS = { '0-3 Months': 3, '3-6 Months': 6, '6-12 Months': 12 };

export const PIPELINES = {
  buyers: { name: 'Buyers', stages: ['Buyer Contract', 'Offer', 'Pending', 'Closed'] },
  sellers: { name: 'Sellers', stages: ['Listed', 'Offer', 'Pending', 'Closed'] },
};

export const SOURCES = ['Zillow', 'Realtor.com', 'Website', 'AZ Flat List', 'Open House', 'Referral', 'Sphere', 'Sign Call', 'Facebook', 'Import'];
export const TASK_TYPES = ['Call', 'Text', 'Email', 'Follow Up', 'Showing', 'Paperwork', 'Other'];
export const APPT_TYPES = ['Buyer Consult', 'Listing Appointment', 'Showing', 'Open House', 'Closing', 'Meeting'];
export const CALL_OUTCOMES = ['Talked', 'Left Message', 'No Answer', 'Bad Number'];

export function money(v) {
  if (v == null || v === '' || isNaN(v)) return '—';
  v = Number(v);
  if (v >= 1e6) return '$' + (v / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M';
  if (v >= 1e3) return '$' + Math.round(v / 1e3) + 'K';
  return '$' + Math.round(v);
}
export const moneyFull = (v) => (v == null || v === '' ? '—' : '$' + Math.round(Number(v)).toLocaleString('en-US'));
export const num = (v) => { const n = Number(String(v ?? '').replace(/[^\d.]/g, '')); return isFinite(n) && n ? n : null; };

export function startOfDay(t = Date.now()) { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
export function dayDiff(isoStr) { return Math.round((startOfDay(new Date(isoStr)) - startOfDay()) / DAY); }
export const sameDay = (a, b) => startOfDay(new Date(a)) === startOfDay(new Date(b));

export function ago(isoStr) {
  if (!isoStr) return 'Never';
  const d = -dayDiff(isoStr);
  if (d <= 0) return 'Today';
  if (d === 1) return 'Yesterday';
  if (d < 14) return d + 'd ago';
  if (d < 60) return Math.round(d / 7) + 'w ago';
  if (d < 365) return Math.round(d / 30) + 'mo ago';
  return Math.round(d / 365) + 'y ago';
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
export const time = (s) => new Date(s).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
export const stamp = (s) => (dayDiff(s) === 0 ? time(s) : shortDate(s) + ', ' + time(s));
export const dateInput = (s) => { const d = new Date(s); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
export const timeInput = (s) => { const d = new Date(s); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
export const fromInputs = (date, t = '09:00') => { const [y, m, d] = date.split('-').map(Number); const [hh, mm] = t.split(':').map(Number); return iso(new Date(y, m - 1, d, hh, mm)); };
export const at = (dayOffset, h, m = 0) => { const d = new Date(); d.setDate(d.getDate() + dayOffset); d.setHours(h, m, 0, 0); return iso(d); };

export const fullName = (c) => (c ? ((c.first || '') + ' ' + (c.last || '')).trim() || 'No name' : '');
export const phoneFmt = (p) => { const d = (p || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : p || ''; };
export const daysSince = (s) => (s ? -dayDiff(s) : Infinity);
export const primaryPhone = (c) => (c.phones && c.phones[0] ? c.phones[0].v : '');
export const primaryEmail = (c) => (c.emails && c.emails[0] ? c.emails[0].v : '');

export function fill(text, c, agent) {
  return String(text || '')
    .replace(/\{first_name\}/g, c?.first || 'there')
    .replace(/\{last_name\}/g, c?.last || '')
    .replace(/\{agent_name\}/g, agent?.name || 'Austin')
    .replace(/\{agent_first\}/g, (agent?.name || 'Austin').split(' ')[0]);
}

export function priceRange(c) {
  if (!c.priceMin && !c.priceMax) return '';
  if (c.priceMin && c.priceMax) return money(c.priceMin) + '–' + money(c.priceMax);
  return money(c.priceMax || c.priceMin);
}

// CSV helpers (import a CRM export, export everything)
export function parseCSV(text) {
  const rows = []; let row = []; let cell = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}
export const toCSV = (rows) => rows.map((r) => r.map((v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\n');
