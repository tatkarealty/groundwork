import { STAGE_TONE } from './lib.js';

const P = {
  dash: 'M4 13h6V4H4zM14 20h6v-9h-6zM14 4v4h6V4zM4 20h6v-3H4z',
  people: 'M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M22 19v-1a4 4 0 0 0-3-3.87M16 3.13a3.5 3.5 0 0 1 0 6.75',
  inbox: 'M3 13h5l1.5 3h5L16 13h5M5.5 5h13L21 13v6H3v-6z',
  tasks: 'M9 11l3 3 8-8M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9',
  cal: 'M8 3v3M16 3v3M4 8h16M5 5h14v15H5z',
  board: 'M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  building: 'M4 21V5l8-3v19M12 8h8v13M4 21h18M8 7v.01M8 11v.01M8 15v.01M16 12v.01M16 16v.01',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
  text: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12z',
  note: 'M5 4h14v16H5zM9 9h6M9 13h6M9 17h3',
  plus: 'M12 5v14M5 12h14',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.3-4.3',
  x: 'M6 6l12 12M18 6 6 18',
  menu: 'M4 7h16M4 12h16M4 17h16',
  stage: 'M5 21V4M5 4h11l-2 4 2 4H5',
  lead: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6',
  appt: 'M8 3v3M16 3v3M4 8h16M5 5h14v15H5zM9 14l2 2 4-4',
  plan: 'M4 6h10M4 12h16M4 18h7M17 4l3 2-3 2',
  deal: 'M3 10l9-6 9 6v10H3zM9 20v-6h6v6',
  check: 'M5 12l5 5 9-10',
  back: 'M15 18l-6-6 6-6',
  next: 'M9 18l6-6-6-6',
  down: 'M6 9l6 6 6-6',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  tag: 'M3 12V4h8l10 10-8 8zM7.5 7.5v.01',
  user: 'M20 21v-1a5 5 0 0 0-5-5H9a5 5 0 0 0-5 5v1M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
  play: 'M7 4l13 8-13 8z',
  pause: 'M7 4h3v16H7zM14 4h3v16h-3z',
  route: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 15V9a4 4 0 0 1 4-4h6M18 9v6a4 4 0 0 1-4 4H8',
  upload: 'M12 16V4M7 9l5-5 5 5M4 20h16',
  in: 'M15 5H5v14h10M10 12h11M17 8l4 4-4 4',
  filter: 'M4 5h16l-6 8v5l-4 2v-7z',
  up: 'M6 15l6-6 6 6',
  folder: 'M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  money: 'M3 7h18v10H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 10v.01M18 14v.01',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8v.01',
  sliders: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4',
  edit: 'M4 20h4L18.5 9.5a2.8 2.8 0 0 0-4-4L4 16zM13.5 6.5l4 4',
  home: 'M4 11l8-7 8 7v9h-5v-6h-6v6H4z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  link: 'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 18h2',
  ext: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
};

export function Icon({ name, size = 16, stroke = 1.75 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name] || ''} />
    </svg>
  );
}

// Strata mark: ground layers, the top one in brand blue.
export function Logo({ size = 24 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 26 26" aria-hidden="true">
      <rect x="1" y="3" width="24" height="5" rx="1.5" fill="#0099d7" />
      <rect x="4" y="10.5" width="18" height="5" rx="1.5" fill="#f4f6f8" />
      <rect x="7" y="18" width="12" height="5" rx="1.5" fill="#f4f6f8" opacity="0.45" />
    </svg>
  );
}

export const Side = ({ side }) => <span className={'side ' + side} title={side === 'res' ? 'Residential' : 'Commercial'}>{side === 'res' ? 'R' : 'C'}</span>;

export function Avatar({ c, lg, sm }) {
  const ini = ((c?.first || c?.name || '?')[0] + ((c?.last || (c?.name || '').split(' ')[1] || '')[0] || '')).toUpperCase();
  return <span className={'avatar' + (lg ? ' lg' : '') + (sm ? ' sm' : '')}>{ini}</span>;
}

export const StagePill = ({ stage }) => <span className={'pill ' + (STAGE_TONE[stage] || '')}>{stage}</span>;

export function Modal({ title, onClose, children, footer, wide, icon }) {
  React.useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-h">{icon && <span className="modal-ic"><Icon name={icon} size={18} /></span>}<h3>{title}</h3><button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" /></button></div>
        {children}
        {footer && <div className="modal-f">{footer}</div>}
      </div>
    </div>
  );
}

export const Field = ({ label, full, children }) => (
  <label className={'field' + (full ? ' full' : '')}><span>{label}</span>{children}</label>
);

// Small dropdown menu used for bulk actions and row menus.
export function Menu({ label, icon, items, className = 'btn sm', title, disabled }) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef(null);
  React.useEffect(() => {
    if (!open) return;
    const f = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', f);
    return () => document.removeEventListener('mousedown', f);
  }, [open]);
  return (
    <span className="menu-wrap" ref={ref}>
      <button className={className} onClick={() => setOpen(!open)} aria-expanded={open} title={title} aria-label={title || label} disabled={disabled}>{icon && <Icon name={icon} size={label ? 14 : 15} />}{label}{label ? <Icon name="down" size={13} /> : null}</button>
      {open && <div className="menu">{items.map((it) => it.label === '-' ? <hr key={Math.random()} /> : <button key={it.label} onClick={() => { setOpen(false); it.onClick(); }}>{it.label}</button>)}</div>}
    </span>
  );
}

// Green check saves, red X cancels.
export function ConfirmButtons({ onSave, onCancel, disabled }) {
  return (
    <span className="confirm-btns">
      <button type="button" className="cf-btn ok" onMouseDown={(e) => e.preventDefault()} onClick={onSave} disabled={disabled} aria-label="Save" title="Save (Enter)"><Icon name="check" size={15} stroke={2.6} /></button>
      <button type="button" className="cf-btn no" onMouseDown={(e) => e.preventDefault()} onClick={onCancel} aria-label="Cancel" title="Cancel (Esc)"><Icon name="x" size={15} stroke={2.6} /></button>
    </span>
  );
}

// A dropdown whose change only applies after the check is clicked.
export function ConfirmSelect({ id, value, onSave, children }) {
  const [v, setV] = React.useState(value);
  React.useEffect(() => setV(value), [value]);
  const dirty = v !== value;
  return (
    <span className={'confirm-field' + (dirty ? ' dirty' : '')}>
      <select id={id} className="input" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setV(value); if (e.key === 'Enter' && dirty) { e.preventDefault(); onSave(v); } }}>{children}</select>
      {dirty && <ConfirmButtons onSave={() => onSave(v)} onCancel={() => setV(value)} />}
    </span>
  );
}
