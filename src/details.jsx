import { useApp } from './ctx.js';
import { Icon, ConfirmButtons } from './ui.jsx';
import { SOURCES, TIMEFRAMES, phoneFmt, money, shortDate, ago, num } from './lib.js';

const { useState, useEffect, useRef } = React;

const YES_NO = ['Yes', 'No', 'Not sure'];

// Field definitions. `get`/`set` map a field to where it lives on the contact.
const top = (k) => ({ get: (c) => c[k] ?? '', set: (c, v) => ({ [k]: v }) });
const det = (k) => ({ get: (c) => c.details?.[k] ?? '', set: (c, v) => ({ details: { ...(c.details || {}), [k]: v } }) });
const phone = (i, label) => ({
  get: (c) => c.phones?.[i]?.v || '',
  set: (c, v) => { const p = [...(c.phones || [])]; const d = v.replace(/\D/g, ''); if (d) p[i] = { v: d, label }; else p.splice(i, 1); return { phones: p.filter(Boolean) }; },
});
const email = (i, label) => ({
  get: (c) => c.emails?.[i]?.v || '',
  set: (c, v) => { const e = [...(c.emails || [])]; if (v.trim()) e[i] = { v: v.trim(), label }; else e.splice(i, 1); return { emails: e.filter(Boolean) }; },
});
const moneyF = (where) => ({ ...where, type: 'money', set: (c, v) => where.set(c, num(v)) });

// Field groups, arranged like Follow Up Boss's profile sections.
export const GROUPS = {
  details: [
    { label: 'Source', options: [...SOURCES, 'Other'], ...top('source'), suffix: (c) => ago(c.created).toLowerCase() },
    { label: 'Price min', ...moneyF(top('priceMin')) },
    { label: 'Price max', ...moneyF(top('priceMax')) },
    { label: 'Timeframe', options: TIMEFRAMES, ...top('timeframe') },
  ],
  financing: [
    { label: 'Lender', ...top('lender') },
    { label: 'Pre-approved', options: YES_NO, ...det('preApproved') },
    { label: 'Loan type', options: ['Conventional', 'FHA', 'VA', 'USDA', 'Cash', 'Other'], ...det('loanType') },
  ],
  contact: [
    { label: 'Other phone', type: 'tel', ...phone(1, 'Other') },
    { label: 'Other email', type: 'email', ...email(1, 'Work') },
    { label: 'Best way to reach', options: ['Call', 'Text', 'Email'], ...det('preferred') },
    { label: 'Motivation', multiline: true, ...det('motivation'), placeholder: 'Why are they moving?' },
  ],
  buying: [
    { label: 'Areas', ...det('areas'), placeholder: 'Cities, neighborhoods, zip codes' },
    { label: 'Property type', options: ['Single family', 'Condo / Townhome', 'Multi-family', 'Manufactured', 'Land'], ...det('propertyType') },
    { label: 'Beds', type: 'number', ...det('beds') },
    { label: 'Baths', type: 'number', ...det('baths') },
    { label: 'Must-haves', multiline: true, ...det('mustHaves'), placeholder: 'Pool, single level, RV gate…' },
    { label: 'Home to sell', options: YES_NO, ...det('homeToSell') },
  ],
  selling: [
    { label: 'Property', ...det('sellAddress'), placeholder: 'Address of the home they’re selling' },
    { label: 'Est. value', ...moneyF(det('sellValue')) },
    { label: 'Mortgage owed', ...moneyF(det('sellOwed')) },
    { label: 'Reason', multiline: true, ...det('sellReason') },
    { label: 'Listed before', options: YES_NO, ...det('listedBefore') },
  ],
  commercial: [
    { label: 'Company', ...top('company') },
    { label: 'Title', ...det('jobTitle') },
    { label: 'Use type', options: ['Medical office', 'Office', 'Retail', 'Industrial / Flex', 'Land', 'Multifamily', 'Other'], ...det('comUse') },
    { label: 'Size needed (SF)', type: 'number', ...det('comSf') },
    { label: 'Budget ($/SF/yr)', type: 'number', ...det('comRate') },
    { label: 'Lease expires', type: 'date', ...det('leaseExp') },
    { label: 'Notes', multiline: true, ...det('comNotes') },
  ],
  personal: [
    { label: 'Birthday', type: 'date', ...det('birthday') },
    { label: 'Home anniversary', type: 'date', ...det('anniversary') },
    { label: 'Occupation', ...det('occupation') },
    { label: 'Kids & pets', ...det('family') },
  ],
};
export const addressField = { label: 'Address', ...top('address'), placeholder: 'Street, city, state, zip' };

const show = (f, v) => {
  if (v === '' || v == null) return null;
  if (f.type === 'tel') return phoneFmt(v);
  if (f.type === 'money') return money(v);
  if (f.type === 'date') { const [y, m, d] = String(v).split('-').map(Number); return y ? new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : v; }
  return String(v);
};

export function InlineField({ c, f, emptyText = 'Add', bare = false }) {
  const { dispatch, toast } = useApp();
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState('');
  const ref = useRef(null);
  useEffect(() => { if (editing) ref.current?.focus(); }, [editing]);

  if (f.readOnly) return <><dt>{f.label}</dt><dd className={f.bad?.(c) ? 'bad' : ''}>{f.readOnly(c)}</dd></>;

  const cur = f.get(c);
  const start = () => { setV(cur ?? ''); setEditing(true); };
  const save = (val = v) => {
    setEditing(false);
    if (String(val ?? '') === String(cur ?? '')) return;
    dispatch({ type: 'contact/update', id: c.id, patch: f.set(c, val) });
    toast(f.label + ' saved');
  };
  const cancel = () => setEditing(false);
  const copy = (e) => { e.stopPropagation(); try { navigator.clipboard.writeText(show(f, cur)).then(() => toast('Copied'), () => {}); } catch (er) {} };
  const id = 'df-' + f.label.replace(/\W+/g, '-').toLowerCase();

  let input;
  if (f.options) {
    input = <select id={id} ref={ref} className="input sm" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') cancel(); if (e.key === 'Enter') { e.preventDefault(); save(); } }}><option value="">—</option>{f.options.map((o) => <option key={o}>{o}</option>)}</select>;
  } else if (f.multiline) {
    input = <textarea id={id} ref={ref} className="input sm" rows={3} value={v} placeholder={f.placeholder} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') cancel(); if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save(); }} />;
  } else {
    const type = f.type === 'money' ? 'text' : f.type || 'text';
    input = <input id={id} ref={ref} className="input sm" type={type} inputMode={f.type === 'money' || f.type === 'number' ? 'numeric' : f.type === 'tel' ? 'tel' : undefined} value={v} placeholder={f.placeholder} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') cancel(); }} />;
  }
  const shown = show(f, cur);
  if (bare) return editing ? <div className="edit-row">{input}<ConfirmButtons onSave={() => save()} onCancel={cancel} /></div> : <button className={'inline-val' + (shown ? '' : ' is-empty')} onClick={start} aria-label={`Edit ${f.label}`}><span>{shown || emptyText}</span></button>;
  return (
    <>
      <dt><label htmlFor={editing ? id : undefined}>{f.label}</label></dt>
      <dd>
        {editing ? <div className="edit-row">{input}<ConfirmButtons onSave={() => save()} onCancel={cancel} /></div> : (
          <button className={'inline-val' + (shown ? '' : ' is-empty')} onClick={start} aria-label={`Edit ${f.label}`}>
            <span className={f.type === 'tel' || f.type === 'money' ? 'num' : ''}>{shown || emptyText}{shown && f.suffix ? <span className="dim">, {f.suffix(c)}</span> : null}</span>
            {shown && f.copy && <span className="icon-btn xs" role="button" tabIndex={-1} onClick={copy} aria-label={'Copy ' + f.label}><Icon name="copy" size={12} /></span>}
          </button>
        )}
      </dd>
    </>
  );
}

export const filledCount = (c, fields) => fields.filter((f) => show(f, f.get(c))).length;
export function FieldRows({ c, fields }) {
  return <dl className="kv fub-kv">{fields.map((f) => <InlineField key={f.label} c={c} f={f} />)}</dl>;
}
