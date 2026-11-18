// Settings → Email & phone: the user's own business number (texting + calling) and the cell
// phone Groundwork rings for their calls.
import { useApp } from './ctx.js';
import { Icon } from './ui.jsx';
import { phoneFmt } from './lib.js';
import { useComm, refreshComm } from './comm.js';

const { useState, useEffect } = React;
const req = async (path, body) => {
  const r = await fetch('/api/comm/' + path, body === undefined ? { credentials: 'same-origin' } : { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Something went wrong. Try again.');
  return d;
};

export function PhoneSettings() {
  const { toast, account } = useApp();
  const comm = useComm(account);
  const [area, setArea] = useState('602');
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [cell, setCell] = useState('');
  const [confirm, setConfirm] = useState(false);
  const ph = comm?.phone || {};
  useEffect(() => { setCell(ph.cell ? phoneFmt(ph.cell) : ''); }, [ph.cell]);
  if (!comm) return null;
  const run = async (f) => { setBusy(true); setErr(''); try { await f(); } catch (e) { setErr(e.message); } setBusy(false); };
  const search = (e) => { e?.preventDefault(); run(async () => { const d = await req('phone/search?area=' + encodeURIComponent(area)); setList(d.numbers); if (!d.numbers.length) setErr('No numbers available in that area code right now. Try a nearby one.'); }); };
  const buy = (n) => run(async () => { await req('phone/buy', { number: n }); await refreshComm(); setList(null); toast('Your business number is ready'); });
  const release = () => run(async () => { await req('phone/release', {}); await refreshComm(); setConfirm(false); toast('Number released'); });
  const saveCell = () => run(async () => { await req('phone/cell', { cell }); await refreshComm(); toast(cell ? 'Cell saved' : 'Cell removed'); });
  const cellDigits = cell.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  const cellChanged = cellDigits !== String(ph.cell || '').replace(/\D/g, '').replace(/^1/, '');

  return (
    <div className="panel em-card" id="phone">
      <div className="panel-h"><h2>Business number</h2><span className="sub">Text and call leads from your own Groundwork number</span></div>
      <div className="pad col" style={{ gap: 16 }}>
        {!comm.voice ? <div className="dim">Phone numbers aren’t set up yet. Your broker needs to connect Twilio.</div> : ph.number ? (
          <div className="mb-on">
            <span className="mb-logo" style={{ background: 'var(--blue)' }}><Icon name="phone" size={18} /></span>
            <div className="grow" style={{ minWidth: 0 }}>
              <b className="num" style={{ fontSize: 17 }}>{phoneFmt(ph.number)}</b> <span className="pill xs good">Active</span>
              <div className="dim" style={{ fontSize: 13 }}>Texts and calls from Groundwork use this number. Leads never see your cell.</div>
            </div>
            {confirm
              ? <span className="row" style={{ gap: 6 }}><button className="btn sm danger" disabled={busy} onClick={release} id="ph-release-yes">Release it</button><button className="btn sm ghost" onClick={() => setConfirm(false)}>Keep</button></span>
              : <button className="btn ghost" onClick={() => setConfirm(true)} id="ph-release">Release</button>}
          </div>
        ) : (
          <>
            <form className="row" style={{ gap: 8, flexWrap: 'wrap' }} onSubmit={search}>
              <label className="dim" htmlFor="ph-area">Area code</label>
              <input id="ph-area" className="input" style={{ width: 90 }} inputMode="numeric" maxLength={3} value={area} onChange={(e) => setArea(e.target.value.replace(/\D/g, ''))} />
              <button className="btn primary" disabled={busy || area.length !== 3} id="ph-search"><Icon name="search" size={14} />{busy && !list ? 'Searching…' : 'Find numbers'}</button>
            </form>
            {list && list.length > 0 && <div className="ph-list" role="list">{list.map((n) => (
              <div className="ph-num" role="listitem" key={n.number}>
                <b className="num">{phoneFmt(n.number)}</b><span className="dim">{[n.locality, n.region].filter(Boolean).join(', ')}</span>
                <span className="grow" /><button className="btn sm primary" disabled={busy} onClick={() => buy(n.number)}>Get this number</button>
              </div>))}</div>}
          </>
        )}
        {comm.voice && (
          <div className="ph-cell">
            <label htmlFor="ph-cell"><b>Your cell phone</b> <span className="dim">— Groundwork rings it for your calls. Leads never see it.</span></label>
            <div className="row" style={{ gap: 8, marginTop: 6 }}>
              <input id="ph-cell" className="input" style={{ maxWidth: 220 }} type="tel" inputMode="tel" placeholder="(602) 555-0100" value={cell} onChange={(e) => setCell(e.target.value)} />
              <button className="btn" disabled={busy || !cellChanged || (cellDigits.length > 0 && cellDigits.length !== 10)} onClick={saveCell} id="ph-cell-save">Save</button>
            </div>
          </div>
        )}
        {err && <div className="err-line" role="alert">{err}</div>}
        {comm.voice && <div className="dim" style={{ fontSize: 12.5, lineHeight: 1.5 }}>
          <b>How calls work:</b> click <b>Call</b> on a lead and Groundwork rings your cell — answer and you’re connected, showing your business number. When someone calls your business number it rings your cell with a quick “Groundwork call from…” first; if you miss it, they can leave a voicemail on the lead’s timeline.
        </div>}
      </div>
    </div>
  );
}
