// Email: settings (connect Outlook / Gmail, signature, tracking), blasts, and the broker's email admin.
import { useApp } from './ctx.js';
import { Icon, Modal, Menu } from './ui.jsx';
import { fullName, stamp, fill } from './lib.js';
import { useComm, refreshComm, uploadAttachment } from './comm.js';
import { PhoneSettings } from './phone.jsx';

const { useState, useRef, useEffect } = React;
const post = async (path, body) => {
  const r = await fetch('/api/comm/' + path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Something went wrong. Try again.');
  return d;
};
export const MERGE = ['{first_name}', '{last_name}', '{agent_name}', '{agent_first}'];
const PROV = { microsoft: { label: 'Outlook / Microsoft 365', short: 'Outlook', color: '#0a64d0' }, google: { label: 'Gmail / Google Workspace', short: 'Gmail', color: '#d93025' } };

/* ================= Email settings (#email) ================= */
export function EmailSettings({ arg }) {
  const { s, dispatch, toast, account } = useApp();
  const comm = useComm(account);
  const me = s.users.find((u) => (u.email || '').toLowerCase() === (account?.email || '').toLowerCase());
  const [sig, setSig] = useState(me?.signature || '');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (arg) { refreshComm(); const m = { connected: 'Mailbox connected', error: 'The mailbox didn’t connect. Try again.', cancelled: 'Connecting was cancelled' }[arg]; if (m) toast(m); history.replaceState(null, '', '#email'); } }, [arg]);
  useEffect(() => { setSig(me?.signature || ''); }, [me?.id]);
  if (!account) return <div className="panel empty">Sign in on groundhq.app to set up email.</div>;
  const mb = comm?.mailbox;
  const disconnect = async () => { setBusy(true); try { await post('disconnect'); await refreshComm(); toast('Mailbox disconnected'); } catch (e) { toast(e.message); } setBusy(false); };
  return (
    <div className="email-page">
      <h1>Email & phone settings</h1>
      <div className="panel em-card">
        <div className="panel-h"><h2>Your mailbox</h2><span className="sub">Send from your real inbox and see replies in Groundwork</span></div>
        <div className="pad">
          {mb ? (
            <div className="mb-on">
              <span className="mb-logo" style={{ background: PROV[mb.provider]?.color }}><Icon name="mail" size={18} /></span>
              <div className="grow" style={{ minWidth: 0 }}>
                <b>{mb.address}</b> <span className="pill xs good">Connected</span>
                <div className="dim" style={{ fontSize: 13 }}>{PROV[mb.provider]?.label} · connected {stamp(mb.connectedAt)}{mb.lastSyncAt ? ' · last checked ' + stamp(mb.lastSyncAt) : ''}</div>
                {mb.error && <div className="banner warn-banner" style={{ marginTop: 8 }}>{mb.error}</div>}
              </div>
              {mb.error && <a className="btn primary" href={'/api/comm/connect/' + mb.provider}>Reconnect</a>}
              <button className="btn ghost" disabled={busy} onClick={disconnect} id="mb-disconnect">Disconnect</button>
            </div>
          ) : (
            <>
              <p className="dim" style={{ marginTop: 0 }}>Connect the mailbox you already use. Emails you send from Groundwork go out from it and show in your Sent folder. Every few minutes Groundwork checks it, and emails to and from your leads land on their timeline — replies mark them unread and pause action plans.</p>
              <div className="mb-pick">
                {['microsoft', 'google'].map((p) => {
                  const ready = comm?.providers?.includes(p);
                  return ready
                    ? <a key={p} className="mb-btn" href={'/api/comm/connect/' + p} id={'connect-' + p}><span className="mb-logo" style={{ background: PROV[p].color }}><Icon name="mail" size={16} /></span><span><b>Connect {PROV[p].short}</b><span className="dim">{PROV[p].label}</span></span></a>
                    : <span key={p} className="mb-btn off" title="Your broker needs to finish setting this up"><span className="mb-logo" style={{ background: PROV[p].color }}><Icon name="mail" size={16} /></span><span><b>{PROV[p].short}</b><span className="dim">Not set up yet</span></span></span>;
                })}
              </div>
              <div className="dim" style={{ fontSize: 12.5, marginTop: 10 }}>{comm?.email ? `Until you connect, email goes out as ${comm.emailFrom}.` : 'Until you connect a mailbox, Groundwork can’t send email for you.'}</div>
            </>
          )}
        </div>
      </div>
      <PhoneSettings />
      <div className="panel em-card">
        <div className="panel-h"><h2>Signature</h2><span className="sub">Added to the bottom of every email you send from Groundwork</span></div>
        <div className="pad col" style={{ gap: 10 }}>
          <textarea id="em-signature" className="input" style={{ minHeight: 110 }} value={sig} onChange={(e) => setSig(e.target.value)} placeholder={`${account.name}\nTatka Realty\n(602) 555-0100`} maxLength={1500} />
          <div className="row" style={{ gap: 10 }}>
            <label className="row" style={{ gap: 8 }}><input type="checkbox" id="em-track" checked={me?.trackEmail !== false} onChange={(e) => me && dispatch({ type: 'user/update', id: me.id, patch: { trackEmail: e.target.checked } })} />Track when people open emails, and link clicks on blasts and plan emails</label>
            <span className="grow" />
            <button className="btn primary" id="em-sig-save" disabled={!me || sig === (me?.signature || '')} onClick={() => { dispatch({ type: 'user/update', id: me.id, patch: { signature: sig.trim() } }); toast('Signature saved'); }}>Save signature</button>
          </div>
          <div className="dim" style={{ fontSize: 12.5 }}>Opens are a good sign, not proof — some email apps (like Apple Mail) load images automatically, and some block them.</div>
        </div>
      </div>
    </div>
  );
}

/* ================= Email blast ================= */
export function BlastModal({ ids, onClose }) {
  const { s, dispatch, toast, account, open } = useApp();
  const comm = useComm(account);
  const people = ids.map((id) => s.contacts.find((c) => c.id === id)).filter(Boolean);
  const opted = new Set((s.emailoptouts || []).map((o) => o.id));
  const ok = people.filter((c) => (c.emails || []).some((e) => !opted.has(String(e.v).toLowerCase())));
  const noEmail = people.filter((c) => !(c.emails || []).length).length;
  const unsub = people.length - ok.length - noEmail;
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [when, setWhen] = useState('now');
  const [at, setAt] = useState('');
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const bodyRef = useRef(null);
  const templates = s.templates.filter((t) => t.kind === 'Email');
  const meUser = s.users.find((u) => (u.email || '').toLowerCase() === (account?.email || '').toLowerCase());
  const sample = ok[0];
  const insert = (tok) => { const el = bodyRef.current; if (!el) { setBody(body + tok); return; } const a = el.selectionStart, b = el.selectionEnd; setBody(body.slice(0, a) + tok + body.slice(b)); setTimeout(() => { el.focus(); el.selectionStart = el.selectionEnd = a + tok.length; }, 0); };
  const send = async () => {
    setBusy(true);
    try {
      const d = await post('blast', { contactIds: ok.map((c) => c.id), subject: subject.trim(), body: body.trim(), sendAt: when === 'later' && at ? new Date(at).toISOString() : undefined, attachments: files });
      dispatch({ type: 'rec/merge', kind: 'blasts', rec: d.blast });
      toast(when === 'later' ? `Scheduled for ${d.queued} ${d.queued === 1 ? 'person' : 'people'}` : `Sending to ${d.queued} ${d.queued === 1 ? 'person' : 'people'}`);
      onClose();
    } catch (e) { toast(e.message); }
    setBusy(false);
  };
  const can = subject.trim() && body.trim() && ok.length && comm?.email && (when === 'now' || at);
  return (
    <Modal title="Email blast" icon="mail" wide onClose={onClose}
      footer={<><span className="dim left" style={{ fontSize: 12.5 }}>{comm?.emailFrom ? 'From ' + comm.emailFrom : ''}</span><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" id="blast-send" disabled={!can || busy} onClick={send}>{busy ? 'Sending…' : when === 'later' ? `Schedule for ${ok.length}` : `Send to ${ok.length}`}</button></>}>
      <div className="modal-b blast" style={{ display: 'block' }}>
        <div className="blast-to">
          <b>{ok.length} {ok.length === 1 ? 'person' : 'people'}</b> will get this, one email each, with their own name filled in.
          {(noEmail > 0 || unsub > 0) && <span className="dim"> Skipping {[noEmail && `${noEmail} with no email`, unsub && `${unsub} unsubscribed`].filter(Boolean).join(' and ')}.</span>}
        </div>
        {!comm?.mailbox && comm?.email && <div className="banner" style={{ margin: '10px 0' }}>Tip: <a href="#email" onClick={onClose}>connect your mailbox</a> so blasts go out from your own inbox.</div>}
        {!comm?.email && <div className="banner warn-banner" style={{ margin: '10px 0' }}>Email isn’t set up. <a href="#email" onClick={onClose}>Connect your mailbox</a> first.</div>}
        <div className="row" style={{ gap: 8, margin: '12px 0 8px', flexWrap: 'wrap' }}>
          {templates.length > 0 && <Menu label="Templates" icon="note" items={templates.map((t) => ({ label: t.name, onClick: () => { setBody(t.body); if (t.subject) setSubject(t.subject); } }))} />}
          <span className="dim" style={{ fontSize: 12.5 }}>Insert:</span>
          {MERGE.map((m) => <button key={m} className="chip" onClick={() => insert(m)}>{m}</button>)}
          <span className="grow" />
          <button className={'chip' + (preview ? ' on' : '')} onClick={() => setPreview(!preview)} disabled={!sample}>Preview</button>
        </div>
        {preview && sample ? (
          <div className="blast-prev panel">
            <div className="dim" style={{ fontSize: 12 }}>To {fullName(sample)} · {sample.emails[0].v}</div>
            <b>{fill(subject, sample, meUser)}</b>
            <div style={{ whiteSpace: 'pre-wrap', marginTop: 8 }}>{fill(body, sample, meUser)}{meUser?.signature ? '\n\n' + meUser.signature : ''}</div>
            <div className="dim" style={{ fontSize: 11.5, marginTop: 14 }}>{s.mailSettings?.footerAddress ? s.mailSettings.footerAddress + ' · ' : ''}Unsubscribe</div>
          </div>
        ) : (<>
          <input id="blast-subject" className="input" placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} />
          <textarea id="blast-body" ref={bodyRef} className="input" style={{ minHeight: 200, marginTop: 8 }} placeholder={'Hi {first_name},\n\n…'} value={body} onChange={(e) => setBody(e.target.value)} />
        </>)}
        <Attachments files={files} setFiles={setFiles} />
        <div className="row" style={{ gap: 10, marginTop: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <div className="seg"><button className={when === 'now' ? 'on' : ''} onClick={() => setWhen('now')}>Send now</button><button className={when === 'later' ? 'on' : ''} onClick={() => setWhen('later')} id="blast-later">Schedule</button></div>
          {when === 'later' && <input className="input auto" type="datetime-local" id="blast-at" value={at} onChange={(e) => setAt(e.target.value)} />}
        </div>
        <div className="dim" style={{ fontSize: 12.5, marginTop: 10 }}>Each email gets your signature and an unsubscribe link{s.mailSettings?.footerAddress ? ' with your business address' : ''}. Large blasts go out in batches over a few minutes.</div>
      </div>
    </Modal>
  );
}

// Pick files to attach (uploaded straight to private storage).
export function Attachments({ files, setFiles, compact }) {
  const { toast } = useApp();
  const ref = useRef(null);
  const [up, setUp] = useState(0);
  const add = async (list) => {
    for (const f of list) {
      if (f.size > 3 * 1024 * 1024) { toast(`${f.name} is over 3 MB — share a link to it instead`); continue; }
      if (files.reduce((n, x) => n + x.size, 0) + f.size > 10 * 1024 * 1024) { toast('Attachments can add up to 10 MB'); break; }
      setUp((n) => n + 1);
      try { const a = await uploadAttachment(f); setFiles((fs) => [...fs, a]); } catch (e) { toast(e.message); }
      setUp((n) => n - 1);
    }
  };
  return (
    <div className={'attach' + (compact ? ' compact' : '')}>
      {files.map((f) => <span key={f.path} className="att"><Icon name="note" size={12} />{f.name}<span className="dim">{f.size < 1048576 ? Math.max(1, Math.round(f.size / 1024)) + ' KB' : (f.size / 1048576).toFixed(1) + ' MB'}</span><button className="icon-btn xs" aria-label={'Remove ' + f.name} onClick={() => setFiles(files.filter((x) => x !== f))}><Icon name="x" size={11} /></button></span>)}
      <button className="btn sm ghost" onClick={() => ref.current?.click()} disabled={up > 0} id="attach-btn"><Icon name="upload" size={13} />{up ? 'Uploading…' : 'Attach'}</button>
      <input ref={ref} type="file" multiple hidden onChange={(e) => { const l = [...(e.target.files || [])]; e.target.value = ''; add(l); }} />
    </div>
  );
}

/* ================= Admin → Email (broker) ================= */
export function EmailAdmin() {
  const { s, dispatch, toast, account } = useApp();
  const [addr, setAddr] = useState(s.mailSettings?.footerAddress || '');
  const [busy, setBusy] = useState(false);
  const blasts = (s.blasts || []).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const stats = new Map((s.emailstats || []).map((x) => [x.id, x]));
  const blastStats = (b) => {
    const acts = s.activities.filter((a) => a.blastId === b.id);
    const st = acts.map((a) => stats.get(a.trackId)).filter(Boolean);
    const unsub = (s.emailoptouts || []).filter((o) => acts.some((a) => a.contactId === o.contactId) && o.at >= b.createdAt).length;
    const waiting = (s.outbox || []).filter((o) => o.blastId === b.id && o.status === 'scheduled').length;
    return { sent: acts.length, opened: st.filter((x) => x.opens > 0).length, clicked: st.filter((x) => x.clicks?.length).length, unsub, waiting, failed: (b.stats?.failed || 0) };
  };
  const cancelBlast = async (b) => {
    const first = (s.outbox || []).find((o) => o.blastId === b.id && o.status === 'scheduled');
    if (!first) return;
    try { await post('cancel', { id: first.id, blast: true }); toast('Blast cancelled'); } catch (e) { toast(e.message); }
  };
  return (
    <div className="col">
      <div className="panel">
        <div className="panel-h"><h2>Email</h2><span className="sub">Settings for every email sent from Groundwork</span></div>
        <div className="pad col" style={{ gap: 10 }}>
          <label className="field"><span>Business mailing address (shown at the bottom of blasts and automated emails)</span>
            <input id="em-footer" className="input" value={addr} onChange={(e) => setAddr(e.target.value)} placeholder="Your Company · PO Box 1234 · Phoenix, AZ 85001" disabled={account?.role !== 'owner'} /></label>
          <div className="dim" style={{ fontSize: 12.5 }}>The federal CAN-SPAM Act requires a valid postal address on marketing emails. A PO Box or registered mailbox works if you’d rather not show an office address.</div>
          <div><button className="btn primary" id="em-footer-save" disabled={busy || addr === (s.mailSettings?.footerAddress || '') || account?.role !== 'owner'} onClick={async () => { setBusy(true); try { const d = await post('mail-settings', { footerAddress: addr }); dispatch({ type: 'mail/settings', settings: d.settings }); toast('Saved'); } catch (e) { toast(e.message); } setBusy(false); }}>Save</button></div>
          <div className="dim" style={{ fontSize: 12.5 }}>Each agent connects their own Outlook or Gmail under their name (top right) → <a href="#email">Email & phone settings</a>.</div>
        </div>
      </div>
      <div className="panel">
        <div className="panel-h"><h2>Email blasts</h2><span className="sub">Select people on the People page, then click the envelope</span></div>
        {blasts.length ? <div className="table-wrap"><table className="grid static">
          <thead><tr><th>Subject</th><th>Sent by</th><th>When</th><th className="num">Sent</th><th className="num">Opened</th><th className="num">Clicked</th><th className="num">Unsub.</th><th /></tr></thead>
          <tbody>{blasts.map((b) => { const x = blastStats(b); return (
            <tr key={b.id}><td>{b.subject}</td><td>{b.by?.name}</td><td>{stamp(b.sendAt || b.createdAt)}</td>
              <td className="num">{x.sent}{x.waiting ? <span className="dim"> +{x.waiting} waiting</span> : ''}</td>
              <td className="num">{x.sent ? Math.round((x.opened / x.sent) * 100) + '%' : '—'}</td><td className="num">{x.sent ? Math.round((x.clicked / x.sent) * 100) + '%' : '—'}</td><td className="num">{x.unsub || 0}</td>
              <td>{x.waiting > 0 && <button className="btn sm ghost" onClick={() => cancelBlast(b)}>Cancel</button>}</td></tr>); })}</tbody>
        </table></div> : <div className="empty">No blasts yet.</div>}
      </div>
    </div>
  );
}
