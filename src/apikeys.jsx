import { useApp } from './ctx.js';
import { Icon, Modal, Field } from './ui.jsx';
import { api } from './account.jsx';
import { SOURCES } from './lib.js';

const { useState, useEffect } = React;
// Each company has its own lead address; its keys only work there.
const endpointFor = (account) => 'https://groundhq.app' + (account?.company && account.company.id !== 'main' ? '/o/' + account.company.id : '') + '/api/v1/leads';

export function ApiKeys() {
  const { account, toast, sides = ['res', 'com'] } = useApp();
  const [keys, setKeys] = useState(null);
  const [err, setErr] = useState('');
  const BLANK = { name: '', source: 'Website', side: 'res', origins: '' };
  const [f, setF] = useState(BLANK);
  const [issued, setIssued] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [tab, setTab] = useState('server');
  const load = () => api('apikeys').then(setKeys).catch((e) => setErr(e.message));
  useEffect(() => { if (account?.role === 'owner') load(); }, [account?.role]);

  if (!account) return <div className="panel empty">API keys are managed on the live site at groundhq.app.</div>;
  if (account.role !== 'owner') return <div className="panel empty">Only the owner can manage API keys.</div>;

  const copy = (v, what = 'Copied') => { try { navigator.clipboard.writeText(v).then(() => toast(what), () => toast('Copy was blocked — select the text instead')); } catch (e) {} };
  const create = async () => {
    setErr('');
    try { const r = await api('apikeys', f); setIssued(r); setF(BLANK); toast('API key created'); load(); } catch (e) { setErr(e.message); }
  };
  const revoke = async (id) => { setConfirm(null); try { await api('apikeys/revoke', { id }); toast('Key revoked'); load(); } catch (e) { setErr(e.message); } };

  const ENDPOINT = endpointFor(account);
  const k = issued?.key || 'YOUR_API_KEY';
  const site = issued?.info.origins[0] || 'https://yourwebsite.com';
  const EX = {
    server: `curl -X POST ${ENDPOINT} \\
  -H "Authorization: Bearer ${k}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "type": "Seller Inquiry",
    "firstName": "Jane",
    "lastName": "Smith",
    "email": "jane@example.com",
    "phone": "602-555-0123",
    "message": "What is my home worth?",
    "address": "123 Main St, Phoenix, AZ 85032",
    "price": 450000,
    "tags": ["Home value"]
  }'`,
    form: `<form action="${ENDPOINT}" method="post">
  <input type="hidden" name="api_key" value="${k}">
  <input type="hidden" name="redirect" value="${site}/thank-you">
  <input type="hidden" name="type" value="Home Value Request">
  <input name="first_name" placeholder="First name" required>
  <input name="last_name" placeholder="Last name">
  <input name="email" type="email" placeholder="Email" required>
  <input name="phone" type="tel" placeholder="Phone">
  <textarea name="message" placeholder="Anything we should know?"></textarea>
  <!-- spam trap: keep hidden -->
  <input name="_gotcha" style="display:none" tabindex="-1" autocomplete="off">
  <button>Send</button>
</form>`,
    js: `await fetch("${ENDPOINT}", {
  method: "POST",
  headers: {
    "Authorization": "Bearer ${k}",
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    type: "Registration",
    firstName, lastName, email, phone, message
  })
});`,
  };

  return (
    <>
      {issued && (
        <div className="panel issued">
          <div className="panel-h"><h2>API key for {issued.info.name}</h2><div className="end"><button className="icon-btn" onClick={() => setIssued(null)} aria-label="Dismiss"><Icon name="x" /></button></div></div>
          <div className="pad col" style={{ gap: 10 }}>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><code className="temp-pw key-text">{issued.key}</code><button className="btn sm" onClick={() => copy(issued.key, 'Key copied')}><Icon name="copy" size={14} />Copy</button></div>
            <div className="muted">Copy it now. Groundwork only stores a scrambled version, so it can't be shown again. If you lose it, revoke it and make a new one. The examples below already include this key.</div>
          </div>
        </div>
      )}

      <div className="panel">
        <div className="panel-h"><h2>API keys</h2><span className="sub">Let websites and tools send leads into Groundwork</span></div>
        {err && <div className="pad"><div className="err-box" role="alert">{err}</div></div>}
        {keys ? (keys.length ? (
          <div className="list">{keys.map((x) => (
            <div className="li" key={x.id}>
              <span className="key-ic"><Icon name="route" size={16} /></span>
              <div className="grow">
                <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><b style={{ fontWeight: 600 }}>{x.name}</b><code className="key-prefix">{x.prefix}…</code><span className="pill xs">{x.side === 'com' ? 'Commercial' : 'Residential'}</span><span className="pill xs">Source: {x.source}</span></div>
                <div className="dim" style={{ fontSize: 12.5 }}>
                  {x.origins.length ? 'Web forms allowed from ' + x.origins.map((o) => o.replace('https://', '')).join(', ') : 'Server use only'}
                  {' · '}{x.uses ? `${x.uses} lead${x.uses === 1 ? '' : 's'} · last ${new Date(x.lastUsed).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : 'not used yet'}
                </div>
              </div>
              {confirm === x.id
                ? <span className="row" style={{ gap: 6 }}><button className="btn sm danger" onClick={() => revoke(x.id)}>Revoke</button><button className="btn sm ghost" onClick={() => setConfirm(null)}>Keep</button></span>
                : <button className="btn sm ghost danger" onClick={() => setConfirm(x.id)}>Revoke</button>}
            </div>
          ))}</div>
        ) : <div className="empty">No API keys yet. Create one for each website below.</div>) : <div className="empty">Loading…</div>}

        <form className="pad key-form" onSubmit={(e) => { e.preventDefault(); create(); }}>
          <label className="field"><span>Name</span><input id="ak-name" className="input" placeholder="AZ Flat List website" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label className="field"><span>Lead source for these leads</span><select id="ak-source" className="input" value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })}>{[...SOURCES, 'Other'].filter((x) => x !== 'Import').map((x) => <option key={x}>{x}</option>)}</select></label>
          <label className="field"><span>Leads go to</span><select id="ak-side" className="input" value={f.side} onChange={(e) => setF({ ...f, side: e.target.value })}>{sides.includes('res') && <option value="res">Residential</option>}{sides.includes('com') && <option value="com">Commercial</option>}</select></label>
          <label className="field wide"><span>Website domains allowed to use it from a form (optional)</span><input id="ak-origins" className="input" placeholder="azflatlist.com, www.azflatlist.com" value={f.origins} onChange={(e) => setF({ ...f, origins: e.target.value })} /></label>
          <div className="wide row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <button className="btn primary" type="submit" disabled={!f.name.trim()}><Icon name="plus" />Create API key</button>
            <span className="dim" style={{ fontSize: 12.5 }}>Leave domains blank if the key will only be used from a website's server code. Add them if a web page sends the form directly.</span>
          </div>
        </form>
      </div>

      <div className="panel">
        <div className="panel-h wrap"><h2>How to send leads</h2>
          <div className="end"><div className="seg">{[['server', 'Server / Zapier'], ['form', 'HTML form'], ['js', 'JavaScript']].map(([id, l]) => <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{l}</button>)}</div></div>
        </div>
        <div className="pad col" style={{ gap: 12 }}>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><span className="muted">Send a POST to</span><code className="endpoint">{ENDPOINT}</code><button className="btn sm" onClick={() => copy(ENDPOINT)}><Icon name="copy" size={14} />Copy</button></div>
          <div className="code-wrap"><pre className="code">{EX[tab]}</pre><button className="btn sm copy-code" onClick={() => copy(EX[tab], 'Example copied')}><Icon name="copy" size={14} />Copy</button></div>
          <div className="api-notes">
            <div><b>What it does.</b> Each lead is checked against everyone in Groundwork by email and phone. A new person gets your Lead Flow rules for that source: assigned agent, action plan, and a spot on Speed to lead. A repeat person gets the inquiry logged and a follow-up task, with no duplicate.</div>
            <div><b>Fields.</b> <code>firstName</code>, <code>lastName</code> (or <code>name</code>), <code>email</code>, <code>phone</code>, <code>message</code>, <code>type</code> (for example Seller Inquiry or Registration), <code>address</code>, <code>price</code>, <code>tags</code>, <code>source</code> (overrides the key's source){sides.includes('com') && <>, <code>side</code> (residential or commercial)</>}. Nested <code>person</code> / <code>property</code> objects (the common lead-provider format) work too. Email or phone is required.</div>
            <div><b>Keys.</b> Send the key as <code>Authorization: Bearer …</code>, as the username in Basic auth, or as an <code>api_key</code> field in a form. A key used in a web page is visible to anyone who views the page source, so it only works from the domains you list and can only add leads. Keep server keys out of web pages.</div>
          </div>
        </div>
      </div>
    </>
  );
}

// Webhooks: Groundwork tells Zapier (or any https address) when things happen.
export function Webhooks() {
  const { account, toast } = useApp();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [url, setUrl] = useState('');
  const [events, setEvents] = useState(['lead.created']);
  const [made, setMade] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = () => api('webhooks').then(setD).catch((e) => setErr(e.message));
  useEffect(() => { if (account) load(); }, []);
  if (!account) return null;
  if (err && !d) return <div className="panel empty">{err}</div>;
  if (!d?.hooks || !d.events) return null;
  const add = async () => {
    setBusy(true); setErr('');
    try { const r = await api('webhooks', { url: url.trim(), events }); setMade(r); setUrl(''); load(); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const test = async (h) => { try { const r = await api('webhooks/test', { id: h.id }); toast(r.result?.ok ? 'Test sent — it arrived' : `Test didn’t arrive (${r.result?.error || 'status ' + r.result?.status})`); load(); } catch (e) { toast(e.message); } };
  const del = async (h) => { if (!confirm(`Stop sending events to ${h.url}?`)) return; try { await api('webhooks/delete', { id: h.id }); toast('Webhook removed'); load(); } catch (e) { toast(e.message); } };
  return (
    <section className="panel" id="webhooks">
      <div className="panel-h"><h2>Webhooks</h2><span className="sub">Send events to Zapier, Make or your own server</span></div>
      <div className="wh-body">
        {d.hooks.map((h) => (
          <div className="wh-row" key={h.id} id={'wh-' + h.id}>
            <div className="grow"><div className="wh-url">{h.url}</div>
              <div className="dim wh-meta">{h.events.map((e) => d.events[e] || e).join(' · ')}{h.last ? <> · Last sent {new Date(h.last.at).toLocaleString()} — {h.last.ok ? <span className="ok-text">delivered</span> : <span className="bad-text">{h.last.error || 'failed, status ' + h.last.status}</span>}</> : ' · Nothing sent yet'}</div></div>
            <button className="btn sm" onClick={() => test(h)}>Send test</button>
            <button className="btn sm ghost danger" onClick={() => del(h)}>Remove</button>
          </div>
        ))}
        <div className="wh-new">
          <Field label="Send events to" full><input className="input" id="wh-url" placeholder="https://hooks.zapier.com/hooks/catch/…" value={url} onChange={(e) => setUrl(e.target.value)} /></Field>
          <div className="wh-events">{Object.entries(d.events).map(([k, l]) => <label key={k} className="check-line"><input type="checkbox" checked={events.includes(k)} onChange={(e) => setEvents(e.target.checked ? [...events, k] : events.filter((x) => x !== k))} /> {l}</label>)}</div>
          {err && <div className="err-line" role="alert">{err}</div>}
          <button className="btn primary" id="wh-add" disabled={busy || !url.trim() || !events.length} onClick={add}>Add webhook</button>
          <p className="dim" style={{ fontSize: 13, margin: 0 }}>In Zapier, pick “Webhooks by Zapier” → “Catch Hook”, paste its address here, then press Send test. Each request carries an <code>X-Groundwork-Signature</code> header you can check with the signing secret.</p>
        </div>
      </div>
      {made && <Modal title="Webhook added" icon="check" onClose={() => setMade(null)} footer={<button className="btn primary" onClick={() => setMade(null)}>Done</button>}>
        <div className="modal-b one"><p style={{ margin: 0 }}>Events now go to <b>{made.hook.url}</b>. If the receiving system checks signatures, give it this signing secret. It won’t be shown again.</p>
          <div className="temp-pw plat-pw" id="wh-secret"><code>{made.secret}</code><button className="btn sm" onClick={() => { navigator.clipboard?.writeText(made.secret); toast('Copied'); }}>Copy</button></div></div>
      </Modal>}
    </section>
  );
}
