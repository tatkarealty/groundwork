import { useApp, go } from './ctx.js';
import { Icon } from './ui.jsx';
import { Logins } from './account.jsx';
import { ApiKeys, Webhooks } from './apikeys.jsx';
import { EmailAdmin } from './email.jsx';
import { Billing } from './billing.jsx';
import { isNativeApp, STAGES, SOURCES, TASK_TYPES, PIPELINES, TIMEFRAMES, uid, iso, parseCSV, toCSV, fullName, primaryPhone, primaryEmail, num, dateInput } from './lib.js';

const { useState } = React;
const TABS = [['logins', 'Users & teams'], ['plans', 'Action Plans'], ['email', 'Email'], ['flow', 'Lead Flow'], ['api', 'API & webhooks'], ['templates', 'Templates'], ['stages', 'Stages & Pipelines'], ['import', 'Import / Export']];

export function Admin({ tab }) {
  const { account } = useApp();
  // Team leads only manage their team; the local demo (no sign-in) keeps a simple agents list.
  // No billing inside the iPhone app: Apple doesn't allow outside payment screens there.
  const billed = account?.role === 'owner' && account.company && account.company.id !== 'main' && !isNativeApp();
  const tabs = account?.role === 'lead' ? [['logins', 'My team']] : account ? (billed ? [...TABS, ['billing', 'Billing']] : TABS) : [...TABS.slice(1), ['team', 'Team']];
  const t = tabs.some(([k]) => k === tab) ? tab : tabs[0][0];
  return (
    <div className="admin">
      <nav className="panel admin-nav" aria-label="Admin">{tabs.map(([k, l]) => <a key={k} href={'#admin-' + k} className={t === k ? 'on' : ''}>{l}</a>)}</nav>
      <div className="col" style={{ minWidth: 0 }}>
        {t === 'logins' && <Logins />}
        {t === 'plans' && <Plans />}
        {t === 'flow' && <LeadFlow />}
        {t === 'api' && <><ApiKeys /><Webhooks /></>}
        {t === 'templates' && <Templates />}
        {t === 'email' && <EmailAdmin />}
        {t === 'team' && <Team />}
        {t === 'stages' && <Stages />}
        {t === 'import' && <ImportExport />}
        {t === 'billing' && <Billing />}
      </div>
    </div>
  );
}

function Plans() {
  const { s, dispatch, toast } = useApp();
  const [selId, setSelId] = useState(s.plans[0]?.id || null);
  const [draft, setDraft] = useState(() => s.plans[0] ? JSON.parse(JSON.stringify(s.plans[0])) : null);
  const [confirm, setConfirm] = useState(false);
  const pick = (p) => { setSelId(p.id); setDraft(JSON.parse(JSON.stringify(p))); setConfirm(false); };
  const create = () => { const p = { id: uid('p'), name: 'New action plan', pauseOnReply: true, steps: [{ day: 0, type: 'Call', title: 'Call', body: '' }] }; setSelId(p.id); setDraft(p); };
  const setStep = (i, k, v) => setDraft({ ...draft, steps: draft.steps.map((st, j) => (j === i ? { ...st, [k]: k === 'day' ? Math.max(0, Number(v) || 0) : v } : st)) });
  const using = (id) => s.contacts.filter((c) => (c.runs || []).some((r) => r.planId === id && r.status === 'running')).length;
  return (
    <div className="split">
      <div className="panel">
        <div className="panel-h"><h2>Action plans</h2><div className="end"><button className="btn sm" onClick={create}><Icon name="plus" size={14} />New</button></div></div>
        <div className="list">{s.plans.map((p) => (
          <button key={p.id} className={'li click as-btn' + (selId === p.id ? ' on' : '')} onClick={() => pick(p)}>
            <div className="grow"><div className="ellipsis">{p.name}</div><div className="dim" style={{ fontSize: 12 }}>{p.steps.length} steps · {using(p.id)} running</div></div>
          </button>
        ))}</div>
      </div>
      {draft ? (
        <div className="panel">
          <div className="panel-h wrap"><input id="plan-name" className="input title-input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} aria-label="Plan name" /></div>
          <div className="pad col" style={{ gap: 12 }}>
            <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={draft.pauseOnReply} onChange={(e) => setDraft({ ...draft, pauseOnReply: e.target.checked })} />Pause the plan when the person replies by text or email</label>
            <div className="dim" style={{ fontSize: 12.5 }}>Each step becomes a task on its day. Email and text steps carry the message so you can send it in one click — or tick “Send automatically” on an email step and it sends itself. Merge fields: {'{first_name}'} {'{last_name}'} {'{agent_name}'} {'{agent_first}'}</div>
            {draft.steps.map((st, i) => (
              <div className="step" key={i}>
                <div className="step-h">
                  <span className="label">Day</span><input className="input day" type="number" min="0" value={st.day} onChange={(e) => setStep(i, 'day', e.target.value)} aria-label="Day" />
                  <select className="input auto" value={st.type} onChange={(e) => setStep(i, 'type', e.target.value)} aria-label="Step type">{['Call', 'Text', 'Email', 'Follow Up', 'Other'].map((x) => <option key={x}>{x}</option>)}</select>
                  <input className="input grow" value={st.title} onChange={(e) => setStep(i, 'title', e.target.value)} placeholder="Task title" aria-label="Task title" />
                  <button className="icon-btn" onClick={() => setDraft({ ...draft, steps: draft.steps.filter((_, j) => j !== i) })} aria-label="Remove step"><Icon name="trash" size={14} /></button>
                </div>
                {st.type === 'Email' && <input className="input" value={st.subject || ''} onChange={(e) => setStep(i, 'subject', e.target.value)} placeholder="Subject" aria-label="Subject" />}
                {(st.type === 'Text' || st.type === 'Email') && <textarea className="input" value={st.body} onChange={(e) => setStep(i, 'body', e.target.value)} placeholder="Message" aria-label="Message" />}
                {st.type === 'Email' && <label className="row step-auto" style={{ gap: 8 }}><input type="checkbox" checked={!!st.auto} onChange={(e) => setStep(i, 'auto', e.target.checked)} /><span><b>Send automatically</b> <span className="dim">— goes out from the agent’s email on its day at 9 AM, with an unsubscribe link. Stops if the plan pauses.</span></span></label>}
              </div>
            ))}
            <div><button className="btn sm" onClick={() => setDraft({ ...draft, steps: [...draft.steps, { day: (draft.steps.at(-1)?.day || 0) + 2, type: 'Call', title: 'Follow-up call', body: '' }] })}><Icon name="plus" size={14} />Add step</button></div>
          </div>
          <div className="modal-f">
            {s.plans.some((p) => p.id === draft.id) && (confirm
              ? <span className="left row"><button className="btn sm danger" onClick={() => { dispatch({ type: 'plan/delete', id: draft.id }); setDraft(null); setSelId(null); toast('Plan deleted'); }}>Delete plan</button><button className="btn sm ghost" onClick={() => setConfirm(false)}>Keep</button></span>
              : <button className="btn ghost left danger" onClick={() => setConfirm(true)}><Icon name="trash" />Delete</button>)}
            <button className="btn primary" onClick={() => { dispatch({ type: 'plan/save', plan: { ...draft, steps: [...draft.steps].sort((a, b) => a.day - b.day) } }); toast('Plan saved'); }}>Save plan</button>
          </div>
        </div>
      ) : <div className="panel empty">Pick a plan or create one.</div>}
    </div>
  );
}

function LeadFlow() {
  const { s, dispatch, toast } = useApp();
  const sources = [...new Set([...SOURCES, ...s.leadFlow.map((r) => r.source)])];
  const rule = (src) => s.leadFlow.find((r) => r.source === src) || { source: src, agentId: '', planId: '' };
  const set = (src, k, v) => { const rules = [...s.leadFlow.filter((r) => r.source !== src), { ...rule(src), [k]: v }]; dispatch({ type: 'leadflow/save', rules }); toast('Lead flow updated'); };
  return (
    <div className="panel">
      <div className="panel-h"><h2>Lead flow</h2><span className="sub">Who gets each new lead, and which action plan starts automatically</span></div>
      <div className="table-wrap"><table className="grid static">
        <thead><tr><th>Lead source</th><th>Assign to</th><th>Start action plan</th></tr></thead>
        <tbody>{sources.map((src) => { const r = rule(src); return (
          <tr key={src}><td>{src}</td>
            <td><select className="input" value={r.agentId} onChange={(e) => set(src, 'agentId', e.target.value)} aria-label={'Agent for ' + src}><option value="">Whoever adds them</option>{s.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></td>
            <td><select className="input" value={r.planId} onChange={(e) => set(src, 'planId', e.target.value)} aria-label={'Plan for ' + src}><option value="">None (just a first-call task)</option>{s.plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></td></tr>); })}</tbody>
      </table></div>
      <div className="pad dim" style={{ fontSize: 12.5 }}>Applies to people added by hand and to leads sent in through the API (Admin → API).</div>
    </div>
  );
}

function Templates() {
  const { s, dispatch, toast } = useApp();
  const [d, setD] = useState(null);
  return (
    <div className="split">
      <div className="panel">
        <div className="panel-h"><h2>Templates</h2><div className="end"><button className="btn sm" onClick={() => setD({ id: uid('tp'), kind: 'Text', name: '', subject: '', body: '' })}><Icon name="plus" size={14} />New</button></div></div>
        <div className="list">{s.templates.map((t) => <button key={t.id} className={'li click as-btn' + (d?.id === t.id ? ' on' : '')} onClick={() => setD({ subject: '', ...t })}><span className="pill xs">{t.kind}</span><span className="grow ellipsis">{t.name}</span></button>)}</div>
      </div>
      {d ? (
        <div className="panel">
          <div className="modal-b">
            <label className="field"><span>Type</span><select className="input" value={d.kind} onChange={(e) => setD({ ...d, kind: e.target.value })}><option>Text</option><option>Email</option></select></label>
            <label className="field"><span>Name</span><input className="input" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} /></label>
            {d.kind === 'Email' && <label className="field full"><span>Subject</span><input className="input" value={d.subject} onChange={(e) => setD({ ...d, subject: e.target.value })} /></label>}
            <label className="field full"><span>Message</span><textarea className="input" style={{ minHeight: 140 }} value={d.body} onChange={(e) => setD({ ...d, body: e.target.value })} /></label>
            <div className="full dim" style={{ fontSize: 12.5 }}>Merge fields: {'{first_name}'} {'{last_name}'} {'{agent_name}'} {'{agent_first}'}</div>
          </div>
          <div className="modal-f">
            {s.templates.some((t) => t.id === d.id) && <button className="btn ghost left danger" onClick={() => { dispatch({ type: 'template/delete', id: d.id }); setD(null); toast('Template deleted'); }}><Icon name="trash" />Delete</button>}
            <button className="btn primary" disabled={!d.name.trim() || !d.body.trim()} onClick={() => { dispatch({ type: 'template/save', template: d }); toast('Template saved'); }}>Save</button>
          </div>
        </div>
      ) : <div className="panel empty">Pick a template or create one.</div>}
    </div>
  );
}

function Team() {
  const { s, dispatch, toast } = useApp();
  const [name, setName] = useState(''); const [email, setEmail] = useState('');
  return (
    <div className="panel">
      <div className="panel-h"><h2>Team</h2><span className="sub">{s.users.length} {s.users.length === 1 ? 'user' : 'users'}</span></div>
      <div className="list">{s.users.map((u) => (
        <div className="li" key={u.id}><span className="avatar sm">{u.name.split(' ').map((x) => x[0]).join('').slice(0, 2)}</span><div className="grow"><div>{u.name}{u.id === s.me && <span className="pill xs" style={{ marginLeft: 6 }}>You</span>}</div><div className="dim" style={{ fontSize: 12.5 }}>{u.role} · {u.email}</div></div><span className="muted num">{s.contacts.filter((c) => c.agentId === u.id && c.stage !== 'Trash').length} people</span></div>
      ))}</div>
      <div className="pad row" style={{ gap: 8, flexWrap: 'wrap', borderTop: '1px solid var(--line)' }}>
        <input id="tm-name" className="input" style={{ maxWidth: 220 }} placeholder="Agent name" value={name} onChange={(e) => setName(e.target.value)} />
        <input id="tm-email" className="input" style={{ maxWidth: 260 }} placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button className="btn" disabled={!name.trim()} onClick={() => { dispatch({ type: 'user/add', user: { id: uid('u'), name: name.trim(), email: email.trim(), role: 'Agent' } }); setName(''); setEmail(''); toast('Agent added'); }}><Icon name="plus" />Add agent</button>
      </div>
      <div className="pad dim" style={{ fontSize: 12.5 }}>Agents can be assigned leads now. Give them a sign-in under Admin → Logins. Seeing only their own people comes with the shared database.</div>
    </div>
  );
}

function Stages() {
  const { s } = useApp();
  return (
    <div className="split even">
      <div className="panel">
        <div className="panel-h"><h2>Person stages</h2></div>
        <div className="list">{STAGES.map((st) => <div className="li tight" key={st}><span className="grow">{st}</span><span className="num muted">{s.contacts.filter((c) => c.stage === st).length}</span></div>)}</div>
      </div>
      <div className="col">
        {Object.values(PIPELINES).map((p) => (
          <div className="panel" key={p.name}>
            <div className="panel-h"><h2>{p.name} pipeline</h2></div>
            <div className="list">{p.stages.map((st) => <div className="li tight" key={st}><span className="grow">{st}</span><span className="num muted">{s.deals.filter((d) => PIPELINES[d.pipeline].name === p.name && d.stage === st).length}</span></div>)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// Column names in a CRM export map by keyword.
const MAP = [
  ['first', (h) => /first/.test(h)], ['last', (h) => /last\s*name|^last$/.test(h)], ['name', (h) => /^(full )?name$/.test(h)],
  ['email', (h) => /e-?mail/.test(h)], ['phone', (h) => /phone|mobile|cell/.test(h)], ['stage', (h) => /stage|status/.test(h)],
  ['source', (h) => /source/.test(h)], ['tags', (h) => /tag/.test(h)], ['agent', (h) => /assigned|agent|owner/.test(h)],
  ['address', (h) => /street|address/.test(h)], ['city', (h) => /city/.test(h)], ['state', (h) => /^state|province/.test(h)], ['zip', (h) => /zip|postal/.test(h)],
  ['background', (h) => /background|notes?$/.test(h)], ['price', (h) => /price/.test(h)], ['timeframe', (h) => /timeframe/.test(h)],
];
function ImportExport() {
  const { s, dispatch, toast } = useApp();
  const [parsed, setParsed] = useState(null);
  const [err, setErr] = useState('');
  const onFile = (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      const rows = parseCSV(String(r.result));
      if (rows.length < 2) { setErr('That file has no rows to import.'); setParsed(null); return; }
      const head = rows[0].map((h) => h.trim().toLowerCase());
      const cols = {};
      MAP.forEach(([k, test]) => { const i = head.findIndex(test); if (i >= 0 && cols[k] == null) cols[k] = i; });
      if (cols.first == null && cols.name == null) { setErr('Could not find a name column. Make sure the first row has headers like "First Name".'); setParsed(null); return; }
      setErr(''); setParsed({ rows: rows.slice(1), cols, head: rows[0], file: file.name });
    };
    r.readAsText(file);
  };
  const build = () => parsed.rows.map((row) => {
    const g = (k) => (parsed.cols[k] != null ? (row[parsed.cols[k]] || '').trim() : '');
    let first = g('first'), last = g('last');
    if (!first && g('name')) { const p = g('name').split(' '); first = p[0]; last = p.slice(1).join(' '); }
    const stage = STAGES.find((x) => x.toLowerCase() === g('stage').toLowerCase()) || (/past|closed/i.test(g('stage')) ? 'Closed' : /contract|pending/i.test(g('stage')) ? 'Under Contract' : /nurture/i.test(g('stage')) ? 'Nurture' : 'Lead');
    const agent = s.users.find((u) => u.name.toLowerCase() === g('agent').toLowerCase());
    const addr = [g('address'), g('city'), [g('state'), g('zip')].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    return {
      id: uid('c'), first, last, stage, phones: g('phone') ? [{ v: g('phone').replace(/\D/g, ''), label: 'Mobile' }] : [], emails: g('email') ? [{ v: g('email'), label: 'Personal' }] : [],
      address: addr, source: g('source') || 'Import', agentId: agent?.id || s.me, lender: '', timeframe: TIMEFRAMES.find((t) => t.toLowerCase() === g('timeframe').toLowerCase().replace(/\s+/g, ' ')) || '', timeframeAt: iso(Date.now()), priceMin: null, priceMax: num(g('price')), tags: g('tags') ? g('tags').split(/[,;|]/).map((t) => t.trim()).filter(Boolean) : [],
      background: g('background'), created: iso(Date.now()), lastComm: null, sides: ['res'], runs: [], unread: false,
    };
  }).filter((c) => c.first || c.last);
  const exportCsv = () => {
    const rows = [['First Name', 'Last Name', 'Stage', 'Phone', 'Email', 'Lead Source', 'Assigned To', 'Tags', 'Address', 'Created', 'Last Communication']]
      .concat(s.contacts.map((c) => [c.first, c.last, c.stage, primaryPhone(c), primaryEmail(c), c.source, s.users.find((u) => u.id === c.agentId)?.name || '', c.tags.join(', '), c.address, dateInput(c.created), c.lastComm ? dateInput(c.lastComm) : '']));
    try { navigator.clipboard.writeText(toCSV(rows)).then(() => toast(`Copied ${s.contacts.length} people as CSV`), () => toast('Copy was blocked by the browser')); } catch (e) { toast('Copy was blocked by the browser'); }
  };
  const preview = parsed ? build() : [];
  return (
    <>
      <div className="panel">
        <div className="panel-h"><h2>Import people from a CSV</h2></div>
        <div className="pad col" style={{ gap: 10 }}>
          <div className="muted">Export your contacts as a CSV from your old CRM, then pick that file here. Columns like First Name, Last Name, Email, Phone, Stage, Lead Source, Tags and Assigned To are matched automatically.</div>
          <label className="btn" style={{ alignSelf: 'flex-start' }}><Icon name="upload" />Choose CSV file<input id="csv-file" type="file" accept=".csv,text/csv" onChange={onFile} hidden /></label>
          {err && <div className="bad">{err}</div>}
          {parsed && (
            <>
              <div><b>{parsed.file}</b> · {preview.length} people found. Matched columns: {Object.keys(parsed.cols).map((k) => <span key={k} className="tag" style={{ marginRight: 4 }}>{k} ← {parsed.head[parsed.cols[k]]}</span>)}</div>
              <div className="table-wrap"><table className="grid static">
                <thead><tr><th>Name</th><th>Stage</th><th>Phone</th><th>Email</th><th>Source</th><th>Tags</th></tr></thead>
                <tbody>{preview.slice(0, 5).map((c) => <tr key={c.id}><td>{fullName(c)}</td><td>{c.stage}</td><td className="num">{primaryPhone(c)}</td><td>{primaryEmail(c)}</td><td>{c.source}</td><td>{c.tags.join(', ')}</td></tr>)}</tbody>
              </table></div>
              <div className="row"><button className="btn primary" onClick={() => { dispatch({ type: 'import', contacts: preview }); toast(`Imported ${preview.length} people`); setParsed(null); go('people'); }}>Import {preview.length} people</button><button className="btn ghost" onClick={() => setParsed(null)}>Cancel</button></div>
            </>
          )}
        </div>
      </div>
      <div className="panel">
        <div className="panel-h"><h2>Export</h2></div>
        <div className="pad row" style={{ gap: 10, flexWrap: 'wrap' }}><span className="muted grow">Copy everyone as CSV to paste into a spreadsheet.</span><button className="btn" onClick={exportCsv}><Icon name="copy" />Copy {s.contacts.length} people as CSV</button></div>
      </div>
      {useApp().account ? <LiveSampleBox /> : <ResetBox />}
    </>
  );
}

function LiveSampleBox() {
  const { s, dispatch, toast } = useApp();
  const [c, setC] = useState(false);
  const n = s.contacts.filter((x) => x.sample).length;
  return (
    <div className="panel">
      <div className="panel-h"><h2>Sample data</h2>{n > 0 && <span className="sub">{n} sample people in the database</span>}</div>
      <div className="pad row" style={{ gap: 10, flexWrap: 'wrap' }}>
        <span className="muted grow">{n ? 'Remove the made-up people, deals, tasks and appointments. Your real data stays.' : 'Add made-up people, deals, tasks and appointments to try things out. Everyone who signs in will see them. Your real data stays, and you can remove the samples anytime.'}</span>
        {n
          ? (c ? <><button className="btn sm danger" onClick={() => { dispatch({ type: 'sample/remove' }); toast('Sample data removed'); setC(false); }}>Remove sample data</button><button className="btn sm ghost" onClick={() => setC(false)}>Cancel</button></> : <button className="btn" onClick={() => setC(true)}>Remove sample data</button>)
          : <button className="btn primary" onClick={() => { dispatch({ type: 'sample/add' }); toast('Sample data added'); }}>Add sample data</button>}
      </div>
    </div>
  );
}

function ResetBox() {
  const { dispatch, toast } = useApp();
  const [c, setC] = useState(false);
  return (
    <div className="panel">
      <div className="panel-h"><h2>Sample data</h2></div>
      <div className="pad row" style={{ gap: 10, flexWrap: 'wrap' }}><span className="muted grow">Reload the made-up sample people and deals. This replaces everything in this browser.</span>
        {c ? <><button className="btn sm danger" onClick={() => { dispatch({ type: 'reset' }); toast('Sample data reloaded'); setC(false); }}>Replace with sample data</button><button className="btn sm ghost" onClick={() => setC(false)}>Cancel</button></> : <button className="btn" onClick={() => setC(true)}>Reload sample data</button>}
      </div>
    </div>
  );
}
