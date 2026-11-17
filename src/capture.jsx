// Lead pages (link-in-bio + lead form + QR code) and the agent's booking link.
import { useApp } from './ctx.js';
import { Icon, Modal, Field, Menu } from './ui.jsx';
import { useComm } from './comm.js';
import { SOURCES } from './lib.js';
import { ACCENTS, SLUG, slugify, newLeadPage, newBooking, leadPageHtml, bookingPageHtml, WEEKDAYS, TIMEZONES } from './capture.js';
import qrcode from 'qrcode-generator';

const { useState, useMemo, useEffect } = React;

const baseUrl = (account) => location.origin + (account?.company && account.company.id !== 'main' ? '/o/' + account.company.id : '');
const ago = (iso) => { if (!iso) return 'No leads yet'; const d = Math.round((Date.now() - new Date(iso)) / 864e5); return 'Last lead ' + (d <= 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago'); };
// Is this address free across the whole company (including pages you can't see)?
async function slugFree(kind, slug, id) {
  try { const r = await fetch(`/api/data?slug=${kind}:${encodeURIComponent(slug)}&id=${encodeURIComponent(id)}`, { credentials: 'same-origin' }); if (!r.ok) return true; return !(await r.json()).taken; } catch { return true; }
}

export function Capture() {
  const { s, account } = useApp();
  const [tab, setTab] = useState(() => { try { return localStorage.getItem('gw:capture-tab') || 'pages'; } catch { return 'pages'; } });
  const pick = (t) => { setTab(t); try { localStorage.setItem('gw:capture-tab', t); } catch {} };
  return (
    <div className="cap">
      <div className="list-title"><h1>Lead pages</h1><span className="grow" />
        <div className="seg" role="tablist"><button id="cap-tab-pages" className={tab === 'pages' ? 'on' : ''} onClick={() => pick('pages')}>Pages &amp; QR codes</button><button id="cap-tab-booking" className={tab === 'booking' ? 'on' : ''} onClick={() => pick('booking')}>Booking link</button></div>
      </div>
      {tab === 'pages' ? <Pages /> : <Booking />}
    </div>
  );
}

/* ---------------- pages ---------------- */
function Pages() {
  const { s, dispatch, account, toast } = useApp();
  const [edit, setEdit] = useState(null);
  const [qr, setQr] = useState(null);
  const me = s.users.find((u) => u.id === s.me) || s.users[0];
  const pages = (s.leadpages || []).slice().sort((a, b) => (b.created || '').localeCompare(a.created || ''));
  const base = baseUrl(account);
  const url = (p) => `${base}/p/${p.slug}`;
  const copy = (t) => { navigator.clipboard?.writeText(t); toast('Link copied'); };
  return (
    <>
      <p className="cap-note">Put a page in your Instagram bio, on a sign rider or an open-house table. Anyone who fills it out lands in People, tagged with the page’s source, and gets your follow-up plan.</p>
      <section className="panel">
        <div className="panel-h"><h2>Your pages</h2><span className="grow" /><button className="btn primary sm" id="lp-new" onClick={() => setEdit(newLeadPage(me, (s.leadpages || []).filter((p) => p.agentId === me?.id).length + 1))}><Icon name="plus" />New page</button></div>
        {pages.length ? pages.map((p) => (
          <div className="cap-row" key={p.id} id={'lp-' + p.id}>
            <span className="cap-swatch" style={{ background: ACCENTS[p.accent] || ACCENTS.blue }} aria-hidden="true" />
            <div className="grow">
              <div className="cap-row-h"><b>{p.title}</b>{p.active ? <span className="pill xs tone-good">Live</span> : <span className="pill xs">Off</span>}<span className="dim">· {p.source}</span>{s.users.length > 1 && <span className="dim">· {s.users.find((u) => u.id === p.agentId)?.name}</span>}</div>
              <div className="cap-url"><a href={url(p)} target="_blank" rel="noopener">{url(p).replace(/^https?:\/\//, '')}</a></div>
              <div className="dim cap-meta">{p.submissions || 0} {p.submissions === 1 ? 'lead' : 'leads'} · {ago(p.lastAt)}</div>
            </div>
            <div className="cap-acts">
              <button className="btn sm" onClick={() => copy(url(p))}><Icon name="copy" />Copy link</button>
              <button className="btn sm" onClick={() => setQr({ title: p.title, url: url(p), slug: p.slug, embed: true })}><Icon name="qr" />QR code</button>
              <button className="btn sm" onClick={() => setEdit(p)}>Edit</button>
              <Menu label="" icon="more" title="More" className="btn sm ghost" items={[
                { label: p.active ? 'Turn off' : 'Turn on', onClick: () => { dispatch({ type: 'leadpage/save', page: { ...p, active: !p.active } }); toast(p.active ? 'Page turned off' : 'Page is live'); } },
                { label: 'Open page', onClick: () => window.open(url(p), '_blank', 'noopener') },
                { label: 'Delete page…', danger: true, onClick: () => { if (confirm(`Delete “${p.title}”? The link and QR code stop working. Leads it brought in stay in People.`)) { dispatch({ type: 'leadpage/delete', id: p.id }); toast('Page deleted'); } } },
              ]} />
            </div>
          </div>
        )) : <div className="empty">No pages yet. Make one for your Instagram bio — it takes a minute.</div>}
      </section>
      {edit && <PageEditor page={edit} onClose={() => setEdit(null)} onSaved={(p, isNew) => { setEdit(null); if (isNew) setQr({ title: p.title, url: url(p), slug: p.slug, embed: true }); }} />}
      {qr && <QrModal {...qr} onClose={() => setQr(null)} />}
    </>
  );
}

function PageEditor({ page, onClose, onSaved }) {
  const { s, dispatch, account, toast } = useApp();
  const isNew = !(s.leadpages || []).some((x) => x.id === page.id);
  const [p, setP] = useState(page);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState(null);
  const set = (k, v) => setP((x) => ({ ...x, [k]: v }));
  const setF = (k, v) => setP((x) => ({ ...x, form: { ...x.form, [k]: v } }));
  const role = account?.role || 'owner';
  const canPickAgent = role !== 'agent';
  const sides = account?.sides || ['res', 'com'];
  const agent0 = s.users.find((u) => u.id === p.agentId) || s.users[0];
  const agent = phone === null ? agent0 : { ...agent0, phone };
  const bk = (s.bookings || []).find((b) => b.agentId === p.agentId && b.active);
  const base = baseUrl(account);
  const preview = useMemo(() => leadPageHtml(p, { agent, company: account?.company?.name || 'Your company', preview: true, bookingUrl: bk ? '#' : null }), [p, agent, bk]);
  const q = p.form.questions || [];
  const save = async () => {
    setErr('');
    const slug = slugify(p.slug);
    if (!p.title.trim()) return setErr('Give the page a title.');
    if (!SLUG.test(slug)) return setErr('Pick a link name using letters, numbers and dashes.');
    for (const l of p.links || []) if (l.url && !/^https?:\/\//i.test(l.url)) return setErr(`“${l.label || l.url}” needs a full link starting with https://`);
    setBusy(true);
    if ((s.leadpages || []).some((x) => x.slug === slug && x.id !== p.id) || !(await slugFree('leadpages', slug, p.id))) { setBusy(false); return setErr(`${base.replace(/^https?:\/\//, '')}/p/${slug} is taken. Try another link name.`); }
    const clean = { ...p, slug, links: (p.links || []).filter((l) => l.url), form: { ...p.form, questions: q.filter((x) => x.label && x.options.length) } };
    if (phone !== null && phone.trim() !== (agent0?.phone || '')) dispatch({ type: 'user/update', id: agent0.id, patch: { phone: phone.trim() } });
    dispatch({ type: 'leadpage/save', page: clean });
    toast(isNew ? 'Page is live' : 'Page saved');
    onSaved(clean, isNew);
  };
  return (
    <Modal title={isNew ? 'New lead page' : 'Edit lead page'} icon="link" wide onClose={onClose} footer={<><span className="err-line" role="alert" style={{ margin: 0, marginRight: 'auto' }}>{err}</span><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" id="lp-save" disabled={busy} onClick={save}>{isNew ? 'Publish page' : 'Save'}</button></>}>
      <div className="cap-edit">
        <div className="cap-form">
          <h4>Page</h4>
          <Field label="Title" full><input id="lp-title" className="input" value={p.title} onChange={(e) => set('title', e.target.value)} /></Field>
          <Field label="Intro" full><textarea className="input" rows={3} value={p.intro} onChange={(e) => set('intro', e.target.value)} /></Field>
          <Field label="Link" full><div className="cap-slug"><span className="dim">{base.replace(/^https?:\/\//, '')}/p/</span><input id="lp-slug" className="input" value={p.slug} onChange={(e) => set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} /></div></Field>
          <div className="cap-colors" role="radiogroup" aria-label="Color">{Object.entries(ACCENTS).map(([k, c]) => <button key={k} type="button" role="radio" aria-checked={p.accent === k} aria-label={k} className={p.accent === k ? 'on' : ''} style={{ background: c }} onClick={() => set('accent', k)} />)}</div>

          <h4>Buttons <span className="dim">(link-in-bio)</span></h4>
          <Field label={`${agent0?.id === s.me ? 'Your' : agent0?.name + '’s'} cell, for Call and Text buttons`} full><input className="input" id="lp-phone" type="tel" placeholder="Leave blank to hide Call and Text" value={phone ?? agent0?.phone ?? ''} onChange={(e) => setPhone(e.target.value)} /></Field>
          {bk ? <label className="check-line"><input type="checkbox" checked={!!p.showBooking} onChange={(e) => set('showBooking', e.target.checked)} /> Show a “Book a time” button (your booking link)</label> : <p className="dim cap-hint">Turn on your booking link to add a “Book a time” button.</p>}
          {(p.links || []).map((l, i) => (
            <div className="cap-line" key={i}>
              <input className="input" aria-label={`Button ${i + 1} label`} placeholder="Label, like Search homes" value={l.label} onChange={(e) => set('links', p.links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
              <input className="input" aria-label={`Button ${i + 1} link`} placeholder="https://" value={l.url} onChange={(e) => set('links', p.links.map((x, j) => (j === i ? { ...x, url: e.target.value.trim() } : x)))} />
              <button className="icon-btn" aria-label={`Remove button ${i + 1}`} onClick={() => set('links', p.links.filter((_, j) => j !== i))}><Icon name="x" /></button>
            </div>
          ))}
          {(p.links || []).length < 6 && <button className="btn sm ghost" id="lp-add-link" onClick={() => set('links', [...(p.links || []), { label: '', url: '' }])}><Icon name="plus" />Add a button</button>}

          <h4>Form</h4>
          <div className="cap-two">
            <Field label="Phone"><select className="input" value={p.form.phone} onChange={(e) => setF('phone', e.target.value)}><option value="required">Required</option><option value="optional">Optional</option><option value="off">Don’t ask</option></select></Field>
            <Field label="Message box"><select className="input" value={p.form.message} onChange={(e) => setF('message', e.target.value)}><option value="optional">Optional</option><option value="required">Required</option><option value="off">Don’t ask</option></select></Field>
          </div>
          {q.map((x, i) => (
            <div className="cap-q" key={x.id}>
              <input className="input" aria-label={`Question ${i + 1}`} placeholder="Question, like Timeframe" value={x.label} onChange={(e) => setF('questions', q.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)))} />
              <input className="input" aria-label={`Question ${i + 1} choices`} placeholder="Choices, separated by commas" value={x.optionsText ?? x.options.join(', ')} onChange={(e) => setF('questions', q.map((y, j) => (j === i ? { ...y, optionsText: e.target.value, options: e.target.value.split(',').map((o) => o.trim()).filter(Boolean).slice(0, 8) } : y)))} />
              <button className="icon-btn" aria-label={`Remove question ${i + 1}`} onClick={() => setF('questions', q.filter((_, j) => j !== i))}><Icon name="x" /></button>
            </div>
          ))}
          {q.length < 3 && <button className="btn sm ghost" onClick={() => setF('questions', [...q, { id: 'q' + Date.now().toString(36), label: '', options: [] }])}><Icon name="plus" />Add a multiple-choice question</button>}
          <div className="cap-two">
            <Field label="Button text"><input className="input" value={p.form.button} onChange={(e) => setF('button', e.target.value)} /></Field>
            <Field label="Thank-you message"><input className="input" value={p.form.thanks} onChange={(e) => setF('thanks', e.target.value)} /></Field>
          </div>

          <h4>Where leads go</h4>
          <div className="cap-two">
            <Field label="Lead source"><input className="input" id="lp-source" list="lp-sources" value={p.source} onChange={(e) => set('source', e.target.value)} /><datalist id="lp-sources">{['Instagram', 'Facebook', 'TikTok', 'Sign rider', 'Open House', 'Business card', ...SOURCES].filter((x, i, a) => a.indexOf(x) === i).map((x) => <option key={x} value={x} />)}</datalist></Field>
            <Field label="Tags"><input className="input" value={(p.tags || []).join(', ')} placeholder="Comma separated" onChange={(e) => set('tags', e.target.value.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 8))} /></Field>
            {canPickAgent && s.users.length > 1 && <Field label="Assign to"><select className="input" value={p.agentId || ''} onChange={(e) => set('agentId', e.target.value)}>{s.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>}
            {sides.length > 1 && <Field label="Side"><select className="input" value={p.side} onChange={(e) => set('side', e.target.value)}><option value="res">Residential</option><option value="com">Commercial</option></select></Field>}
            <Field label="Action plan"><select className="input" value={p.planId || ''} onChange={(e) => set('planId', e.target.value)}><option value="">Use Lead Flow rules</option>{(s.plans || []).map((pl) => <option key={pl.id} value={pl.id}>{pl.name}</option>)}</select></Field>
          </div>
        </div>
        <div className="cap-preview"><div className="cap-phone"><iframe title="Preview" srcDoc={preview} sandbox="" /></div><p className="dim">Preview</p></div>
      </div>
    </Modal>
  );
}

/* ---------------- QR code ---------------- */
export function QrModal({ title, url, slug, embed, onClose }) {
  const { toast } = useApp();
  const svg = useMemo(() => { const q = qrcode(0, 'M'); q.addData(url); q.make(); return q.createSvgTag({ cellSize: 8, margin: 4, scalable: true }); }, [url]);
  const file = (slug || 'groundwork') + '-qr';
  const dl = (href, name) => { const a = document.createElement('a'); a.href = href; a.download = name; document.body.appendChild(a); a.click(); a.remove(); };
  const png = () => {
    const img = new Image();
    img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 1200; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1200, 1200); g.drawImage(img, 0, 0, 1200, 1200); dl(c.toDataURL('image/png'), file + '.png'); };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', '<svg width="1200" height="1200" '));
  };
  const code = `<iframe src="${url}" title="${String(title).replace(/"/g, '&quot;')}" style="width:100%;max-width:560px;height:820px;border:0"></iframe>`;
  return (
    <Modal title={'QR code — ' + title} icon="qr" onClose={onClose} footer={<button className="btn primary" onClick={onClose}>Done</button>}>
      <div className="modal-b one">
        <div className="cap-qr" id="qr-box" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="dim" style={{ margin: 0, textAlign: 'center', wordBreak: 'break-all' }}>{url}</p>
        <div className="cap-qr-acts"><button className="btn" id="qr-png" onClick={png}>Download PNG</button><button className="btn" onClick={() => dl('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), file + '.svg')}>Download SVG (for print)</button><button className="btn ghost" onClick={() => { navigator.clipboard?.writeText(url); toast('Link copied'); }}><Icon name="copy" />Copy link</button></div>
        {embed && <><p style={{ margin: '6px 0 0', fontWeight: 600 }}>Put it on your website</p><textarea className="input mono" readOnly rows={3} value={code} onFocus={(e) => e.target.select()} /><button className="btn sm ghost" style={{ justifySelf: 'start' }} onClick={() => { navigator.clipboard?.writeText(code); toast('Embed code copied'); }}><Icon name="copy" />Copy embed code</button></>}
      </div>
    </Modal>
  );
}

/* ---------------- booking link ---------------- */
function Booking() {
  const { s, dispatch, account, toast } = useApp();
  const comm = useComm(account);
  const role = account?.role || 'owner';
  const [who, setWho] = useState(s.me);
  const agent = s.users.find((u) => u.id === who) || s.users[0];
  const saved = (s.bookings || []).find((b) => b.agentId === agent?.id);
  const [b, setB] = useState(() => saved || newBooking(agent));
  useEffect(() => { setB(saved || newBooking(agent)); setDirty(false); }, [agent?.id]);
  const [dirty, setDirty] = useState(false);
  const [err, setErr] = useState('');
  const [qr, setQr] = useState(false);
  const set = (k, v) => { setB((x) => ({ ...x, [k]: v })); setDirty(true); };
  const base = baseUrl(account);
  const link = `${base}/b/${b.slug}`;
  const preview = useMemo(() => bookingPageHtml(b, { agent, company: account?.company?.name || 'Your company', preview: true }), [b, agent]);
  const mine = agent?.id === s.me;
  const cal = comm?.mailbox?.calendar ? `Open times skip anything on your ${comm.mailbox.label} calendar, and bookings are added to it.` : 'Open times skip appointments in Groundwork’s calendar. Connect Outlook or Gmail in Email settings to also skip everything on that calendar.';
  const save = async (active = b.active) => {
    setErr('');
    const slug = slugify(b.slug);
    if (!SLUG.test(slug)) return setErr('Pick a link name using letters, numbers and dashes.');
    const types = (b.types || []).filter((t) => t.name.trim());
    if (!types.length) return setErr('Add at least one meeting type.');
    if (!Object.values(b.hours || {}).some((d) => d.length)) return setErr('Turn on at least one day.');
    for (const d of Object.values(b.hours)) for (const [x, y] of d) if (x >= y) return setErr('Each day’s end time has to be after its start time.');
    if ((s.bookings || []).some((x) => x.slug === slug && x.id !== b.id) || !(await slugFree('bookings', slug, b.id))) return setErr(`${base.replace(/^https?:\/\//, '')}/b/${slug} is taken. Try another link name.`);
    const clean = { ...b, slug, types, active };
    dispatch({ type: 'booking/save', booking: clean });
    setB(clean); setDirty(false);
    toast(active ? (b.active ? 'Booking link saved' : 'Booking link is live') : 'Booking link turned off');
  };
  const setDay = (wd, on) => set('hours', { ...b.hours, [wd]: on ? [['09:00', '17:00']] : [] });
  const setTime = (wd, i, v) => set('hours', { ...b.hours, [wd]: [[i === 0 ? v : b.hours[wd][0][0], i === 1 ? v : b.hours[wd][0][1]]] });
  return (
    <>
      <p className="cap-note">Share one link and let people pick a time. Each booking adds the person to People, puts the appointment on your calendar, and emails you both a confirmation.</p>
      <div className="cap-book">
        <section className="panel cap-book-form">
          <div className="panel-h"><h2>{mine ? 'Your booking link' : `${agent?.name}’s booking link`}</h2><span className="grow" />{saved?.active ? <span className="pill xs tone-good">Live</span> : <span className="pill xs">Off</span>}</div>
          <div className="cap-form pad">
            {role !== 'agent' && s.users.length > 1 && <Field label="Booking link for" full><select className="input" id="bk-who" value={who} onChange={(e) => setWho(e.target.value)}>{s.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>}
            {saved?.active && <div className="cap-live"><a href={link} target="_blank" rel="noopener" id="bk-link">{link.replace(/^https?:\/\//, '')}</a><button className="btn sm" onClick={() => { navigator.clipboard?.writeText(link); toast('Link copied'); }}><Icon name="copy" />Copy</button><button className="btn sm" onClick={() => setQr(true)}><Icon name="qr" />QR code</button></div>}
            <Field label="Title" full><input className="input" id="bk-title" value={b.title} onChange={(e) => set('title', e.target.value)} /></Field>
            <Field label="Intro" full><textarea className="input" rows={2} value={b.intro} onChange={(e) => set('intro', e.target.value)} /></Field>
            <Field label="Link" full><div className="cap-slug"><span className="dim">{base.replace(/^https?:\/\//, '')}/b/</span><input className="input" id="bk-slug" value={b.slug} onChange={(e) => set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} /></div></Field>

            <h4>Meeting types</h4>
            {(b.types || []).map((t, i) => (
              <div className="cap-type" key={t.id}>
                <input className="input" aria-label={`Meeting ${i + 1} name`} value={t.name} placeholder="Name, like Listing consultation" onChange={(e) => set('types', b.types.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                <select className="input" aria-label={`Meeting ${i + 1} length`} value={t.mins} onChange={(e) => set('types', b.types.map((x, j) => (j === i ? { ...x, mins: Number(e.target.value) } : x)))}>{[15, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m} min</option>)}</select>
                <input className="input" aria-label={`Meeting ${i + 1} location`} value={t.location} placeholder="Where (Phone call, Zoom, office…)" onChange={(e) => set('types', b.types.map((x, j) => (j === i ? { ...x, location: e.target.value } : x)))} />
                <button className="icon-btn" aria-label={`Remove meeting ${i + 1}`} onClick={() => set('types', b.types.filter((_, j) => j !== i))}><Icon name="x" /></button>
              </div>
            ))}
            {(b.types || []).length < 5 && <button className="btn sm ghost" onClick={() => set('types', [...(b.types || []), { id: 'm' + Date.now().toString(36), name: '', mins: 30, location: '' }])}><Icon name="plus" />Add a meeting type</button>}

            <h4>Available hours</h4>
            <div className="cap-hours">{[1, 2, 3, 4, 5, 6, 0].map((wd) => { const d = b.hours?.[wd] || []; return (
              <div className="cap-day" key={wd}>
                <label className="check-line" style={{ margin: 0 }}><input type="checkbox" aria-label={WEEKDAYS[wd]} checked={!!d.length} onChange={(e) => setDay(wd, e.target.checked)} /> <b>{WEEKDAYS[wd]}</b></label>
                {d.length ? <><input className="input" type="time" aria-label={`${WEEKDAYS[wd]} start`} value={d[0][0]} onChange={(e) => setTime(wd, 0, e.target.value)} /><span className="dim">to</span><input className="input" type="time" aria-label={`${WEEKDAYS[wd]} end`} value={d[0][1]} onChange={(e) => setTime(wd, 1, e.target.value)} /></> : <span className="dim">Unavailable</span>}
              </div>
            ); })}</div>
            <div className="cap-two">
              <Field label="Time zone"><select className="input" value={b.tz} onChange={(e) => set('tz', e.target.value)}>{TIMEZONES.map(([z, l]) => <option key={z} value={z}>{l}</option>)}</select></Field>
              <Field label="Gap between meetings"><select className="input" value={b.buffer} onChange={(e) => set('buffer', Number(e.target.value))}>{[0, 10, 15, 30, 60].map((m) => <option key={m} value={m}>{m ? m + ' min' : 'None'}</option>)}</select></Field>
              <Field label="Earliest booking"><select className="input" value={b.notice} onChange={(e) => set('notice', Number(e.target.value))}>{[[1, '1 hour ahead'], [2, '2 hours ahead'], [4, '4 hours ahead'], [12, '12 hours ahead'], [24, '1 day ahead'], [48, '2 days ahead']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
              <Field label="How far ahead"><select className="input" value={b.days} onChange={(e) => set('days', Number(e.target.value))}>{[7, 14, 21, 30, 60].map((d) => <option key={d} value={d}>{d} days</option>)}</select></Field>
              <Field label="Lead source"><input className="input" value={b.source} onChange={(e) => set('source', e.target.value)} /></Field>
              <Field label="Action plan for new people"><select className="input" value={b.planId || ''} onChange={(e) => set('planId', e.target.value)}><option value="">Use Lead Flow rules</option>{(s.plans || []).map((pl) => <option key={pl.id} value={pl.id}>{pl.name}</option>)}</select></Field>
            </div>
            <div className="cap-colors" role="radiogroup" aria-label="Color">{Object.entries(ACCENTS).map(([k, c]) => <button key={k} type="button" role="radio" aria-checked={b.accent === k} aria-label={k} className={b.accent === k ? 'on' : ''} style={{ background: c }} onClick={() => set('accent', k)} />)}</div>
            <p className="cap-hint dim"><Icon name="cal" size={14} /> {cal}</p>
            {err && <div className="err-line" role="alert">{err}</div>}
            <div className="cap-save">
              {saved?.active ? <><button className="btn primary" id="bk-save" disabled={!dirty} onClick={() => save(true)}>Save changes</button><button className="btn ghost" onClick={() => save(false)}>Turn off link</button></> : <button className="btn primary" id="bk-save" onClick={() => save(true)}>Turn on booking link</button>}
            </div>
          </div>
        </section>
        <div className="cap-preview"><div className="cap-phone"><iframe title="Booking page preview" srcDoc={preview} sandbox="" /></div><p className="dim">Preview</p></div>
      </div>
      {qr && <QrModal title={b.title} url={link} slug={b.slug} onClose={() => setQr(false)} />}
    </>
  );
}
