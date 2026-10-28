const P = {
  today: 'M3 13h4l3 7 4-16 3 9h4',
  people: 'M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M22 19v-1a4 4 0 0 0-3-3.87M16 3.13a3.5 3.5 0 0 1 0 6.75',
  tasks: 'M9 11l3 3 8-8M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9',
  board: 'M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z',
  building: 'M4 21V5l8-3v19M12 8h8v13M4 21h18M8 7v.01M8 11v.01M8 15v.01M16 12v.01M16 16v.01',
  lease: 'M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 16h6',
  map: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14',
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
  meeting: 'M8 3v3M16 3v3M4 8h16M5 5h14v15H5z',
  check: 'M5 12l5 5 9-10',
  back: 'M15 18l-6-6 6-6',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
};

export function Icon({ name, size = 16, stroke = 1.75 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name] || ''} />
    </svg>
  );
}

// Strata mark: ground layers, the top one in brand blue.
export function Logo({ size = 26 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 26 26" aria-hidden="true">
      <rect x="1" y="3" width="24" height="5" rx="1.5" fill="#0099d7" />
      <rect x="4" y="10.5" width="18" height="5" rx="1.5" fill="#f4f6f8" />
      <rect x="7" y="18" width="12" height="5" rx="1.5" fill="#f4f6f8" opacity="0.45" />
    </svg>
  );
}

export const Side = ({ side }) => <span className={'side ' + side} title={side === 'res' ? 'Residential' : 'Commercial'}>{side === 'res' ? 'R' : 'C'}</span>;

export function Avatar({ c, lg }) {
  const ini = ((c.first || '?')[0] + ((c.last || '')[0] || '')).toUpperCase();
  return <span className={'avatar' + (lg ? ' lg' : '')}>{ini}</span>;
}

const STAGE_TONE = { Lead: 'good', Nurture: '', Active: 'blue', 'Under Contract': 'warn', Closed: 'solid' };
export const StagePill = ({ stage }) => <span className={'pill ' + (STAGE_TONE[stage] || '')}>{stage}</span>;

export function Modal({ title, onClose, children, footer }) {
  React.useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-h"><h3>{title}</h3><button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" /></button></div>
        {children}
        {footer && <div className="modal-f">{footer}</div>}
      </div>
    </div>
  );
}

export const Field = ({ label, full, children }) => (
  <label className={'field' + (full ? ' full' : '')}><span>{label}</span>{children}</label>
);
