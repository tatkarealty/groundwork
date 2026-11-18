import { useApp, go, SMART, TAGS, EMPTY_FILTERS, passes, listTest, openTasks, userName, dueTone } from './ctx.js';
import { Icon, Avatar, StagePill, Side, Modal, Menu, ConfirmSelect } from './ui.jsx';
import { STAGES, SOURCES, CALL_OUTCOMES, fullName, phoneFmt, primaryPhone, primaryEmail, ago, due, daysSince, priceRange, uid, iso, at, stamp } from './lib.js';
import { act } from './store.js';
import { listOrder } from './person.jsx';

const { useState, useMemo } = React;

const SORTS = {
  created: (a, b) => b.created.localeCompare(a.created),
  name: (a, b) => fullName(a).localeCompare(fullName(b)),
  stage: (a, b) => STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage),
  lastComm: (a, b) => (a.lastComm || '').localeCompare(b.lastComm || ''),
};

export function People() {
  const { s, dispatch, open, toast } = useApp();
  const [listId, setListId] = useState('all');
  const [f, setF] = useState(EMPTY_FILTERS);
  const [sort, setSort] = useState('created');
  const [sel, setSel] = useState([]);
  const [saving, setSaving] = useState(false);
  const [listName, setListName] = useState('');
  const [tagging, setTagging] = useState(false);
  const [tag, setTag] = useState('');

  const filtering = Object.values(f).some(Boolean);
  const base = listTest(s, listId);
  const rows = useMemo(() => s.contacts.filter((c) => base(c) && (!filtering || passes(c, listId === 'trash' ? { ...f, stage: 'Trash' } : f, s))).sort(SORTS[sort]), [s, listId, f, sort]);
  const allTags = [...new Set([...TAGS.map((t) => t.tag), ...s.contacts.flatMap((c) => c.tags)])].sort((a, b) => a.localeCompare(b));
  const curName = SMART.find((l) => l.id === listId)?.label || s.lists.find((l) => l.id === listId)?.name;
  const pickList = (id) => { setListId(id); setF(EMPTY_FILTERS); setSel([]); };
  const setFilter = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setSel([]); };
  const allSel = rows.length > 0 && sel.length === rows.length;
  const toggle = (id) => setSel(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);
  const bulk = (payload, msg) => { dispatch({ type: 'bulk', ids: sel, ...payload }); toast(msg); setSel([]); };
  const saveList = () => {
    if (!listName.trim()) return;
    const id = uid('l');
    dispatch({ type: 'list/save', list: { id, name: listName.trim(), filters: f } });
    setSaving(false); setListName(''); setListId(id); setF(EMPTY_FILTERS); toast('Smart list saved');
  };
  const Th = ({ k, children }) => <th><button className={'th-sort' + (sort === k ? ' on' : '')} onClick={() => setSort(k)}>{children}{sort === k && <Icon name="down" size={11} />}</button></th>;

  listOrder.ids = rows.map((r) => r.id);
  const cur = SMART.find((l) => l.id === listId);
  const count = (test) => s.contacts.filter((c) => test(c, s)).length;
  const target = sel.length ? sel : [];
  const [showFilters, setShowFilters] = useState(false);
  const nFilters = Object.values(f).filter(Boolean).length;
  const Item = ({ l }) => {
    const n = l.id === 'all' ? null : count(l.test);
    return (
      <button className={'sl' + (listId === l.id ? ' on' : '') + (l.group === 'today' && n ? ' due' : '')} id={'sl-' + l.id} onClick={() => pickList(l.id)} title={l.desc}>
        <span className="grow ellipsis">{l.label}</span>{n ? <span className="sl-n">{n}</span> : null}
      </button>
    );
  };
  return (
    <div className="people-page">
      <aside className="people-side" aria-label="Smart lists">
        <div className="side-h"><Icon name="people" size={16} /><b>People</b></div>
        <Item l={SMART[0]} />
        <div className="side-label">Call today</div>
        {SMART.filter((l) => l.group === 'today').map((l) => <Item key={l.id} l={l} />)}
        <div className="side-label">Keep in touch</div>
        {SMART.filter((l) => l.group === 'touch').map((l) => <Item key={l.id} l={l} />)}
        {s.lists.length > 0 && <div className="side-label">My Lists</div>}
        {s.lists.map((l) => (
          <div key={l.id} className="custom-list">
            <button className={'sl' + (listId === l.id ? ' on' : '')} onClick={() => pickList(l.id)}><span className="grow ellipsis">{l.name}</span><span className="sl-n">{s.contacts.filter((c) => passes(c, l.filters, s)).length}</span></button>
            <button className="icon-btn xs" aria-label={'Delete list ' + l.name} onClick={() => { dispatch({ type: 'list/delete', id: l.id }); if (listId === l.id) pickList('all'); }}><Icon name="x" size={12} /></button>
          </div>
        ))}
        <div className="side-label">Views</div>
        {SMART.filter((l) => l.group === 'more').map((l) => <Item key={l.id} l={l} />)}
      </aside>

      <section className="people-main">
        <div className="list-title">
          <h1>{curName || 'All people'}</h1>
          {cur?.desc && <p className="list-desc">{cur.cadence && <span className="cadence">{cur.cadence}</span>}{cur.desc}</p>}
        </div>

        <div className="people-tools">
          <span className="count">{sel.length ? `${sel.length} selected` : `${rows.length} ${rows.length === 1 ? 'person' : 'people'}`}</span>
          <div className="icon-group" role="toolbar" aria-label="Actions for selected people">
            <button className="tool" title="Start calling" aria-label="Start calling" disabled={!rows.length} onClick={() => open({ kind: 'call', ids: sel.length ? sel : rows.map((r) => r.id) })}><Icon name="phone" size={15} /></button>
            <button className="tool" title="Email blast" aria-label="Email blast" id="tool-blast" disabled={!rows.length} onClick={() => open({ kind: 'blast', ids: sel.length ? sel : rows.map((r) => r.id) })}><Icon name="mail" size={15} /></button>
            <Menu className="tool" icon="user" label="" title="Assign" disabled={!target.length} items={s.users.map((u) => ({ label: 'Assign to ' + u.name, onClick: () => bulk({ agentId: u.id }, `Assigned to ${u.name}`) }))} />
            <Menu className="tool" icon="stage" label="" title="Change stage" disabled={!target.length} items={STAGES.map((st) => ({ label: st, onClick: () => bulk({ stage: st }, `Moved to ${st}`) }))} />
            <Menu className="tool" icon="plan" label="" title="Start action plan" disabled={!target.length} items={s.plans.map((p) => ({ label: p.name, onClick: () => bulk({ planId: p.id }, `Started “${p.name}”`) }))} />
            <button className="tool" title="Add tag" aria-label="Add tag" disabled={!target.length} onClick={() => setTagging(!tagging)}><Icon name="tag" size={15} /></button>
          </div>
          {tagging && target.length > 0 && <span className="row" style={{ gap: 6 }}><input id="bulk-tag" className="input pill-in" style={{ width: 160 }} placeholder="Tag" list="tag-list" value={tag} onChange={(e) => setTag(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && tag.trim()) { bulk({ tag: tag.trim() }, 'Tag added'); setTag(''); setTagging(false); } }} autoFocus /><datalist id="tag-list">{allTags.map((t) => <option key={t} value={t} />)}</datalist><button className="btn sm primary" disabled={!tag.trim()} onClick={() => { bulk({ tag: tag.trim() }, 'Tag added'); setTag(''); setTagging(false); }}>Add</button></span>}
          {sel.length > 0 && <button className="btn sm ghost" onClick={() => setSel([])}>Clear</button>}
          <span className="grow" />
          <select id="f-agent" className="input pill-select" value={f.agentId} onChange={setFilter('agentId')} aria-label="Agent"><option value="">Everyone</option>{s.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
          <button className={'btn sm' + (showFilters || nFilters ? ' on' : '')} onClick={() => setShowFilters(!showFilters)}><Icon name="filter" size={14} />Filters{nFilters ? ` (${nFilters})` : ''}</button>
        </div>

        {(showFilters || nFilters > 0) && (
          <div className="filters">
            <select id="f-stage" className="input" value={f.stage} onChange={setFilter('stage')} aria-label="Stage"><option value="">Any stage</option>{STAGES.map((x) => <option key={x}>{x}</option>)}</select>
            <select id="f-source" className="input" value={f.source} onChange={setFilter('source')} aria-label="Source"><option value="">Any source</option>{SOURCES.map((x) => <option key={x}>{x}</option>)}</select>
            <select id="f-tag" className="input" value={f.tag} onChange={setFilter('tag')} aria-label="Tag"><option value="">Any tag</option>{allTags.map((x) => <option key={x}>{x}</option>)}</select>
            <select id="f-last" className="input" value={f.last} onChange={setFilter('last')} aria-label="Last communication"><option value="">Any last contact</option><option value="never">Never contacted</option><option value="7">No contact 7+ days</option><option value="30">No contact 30+ days</option><option value="90">No contact 90+ days</option></select>
            {nFilters > 0 && <button className="btn sm ghost" onClick={() => setF(EMPTY_FILTERS)}>Clear filters</button>}
            {nFilters > 0 && !saving && <button className="btn sm" onClick={() => setSaving(true)}>Save as smart list</button>}
            {saving && <span className="row" style={{ gap: 6 }}><input id="list-name" className="input" style={{ width: 180 }} placeholder="List name" value={listName} onChange={(e) => setListName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && saveList()} autoFocus /><button className="btn sm primary" onClick={saveList}>Save</button><button className="btn sm ghost" onClick={() => setSaving(false)}>Cancel</button></span>}
          </div>
        )}

        <div className="card">
          {rows.length ? (
            <div className="table-wrap">
              <table className="grid">
                <thead><tr>
                  <th className="cb"><input id="sel-all" type="checkbox" checked={allSel} onChange={() => setSel(allSel ? [] : rows.map((r) => r.id))} aria-label="Select all" /></th>
                  <Th k="name">Name</Th><Th k="stage">Stage</Th><th className="hide-sm">Phone</th><th className="hide-sm">Price</th><th className="hide-sm">Agent</th><Th k="lastComm">Last Comm.</Th><th className="hide-sm">Next Task</th><th className="hide-sm"><button className={'th-sort' + (sort === 'created' ? ' on' : '')} onClick={() => setSort('created')}>Created{sort === 'created' && <Icon name="down" size={11} />}</button></th>
                </tr></thead>
                <tbody>
                  {rows.map((c) => {
                    const t = openTasks(s, c.id)[0];
                    return (
                      <tr key={c.id} className={sel.includes(c.id) ? 'sel' : ''} onClick={() => go('person-' + c.id)}>
                        <td className="cb" onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={sel.includes(c.id)} onChange={() => toggle(c.id)} aria-label={'Select ' + fullName(c)} /></td>
                        <td className="name-cell"><div className="row" style={{ gap: 6 }}><span className={'pname' + (c.unread ? ' unread' : '')}>{fullName(c)}</span>{c.unread && <span className="dot" style={{ background: 'var(--blue)' }} title="Unread message" />}{c.sides.includes('com') && <Side side="com" />}{c.sample && <span className="pill xs">Sample</span>}</div><div className="sub-line">{c.source}</div></td>
                        <td><StagePill stage={c.stage} /></td>
                        <td className="hide-sm num">{phoneFmt(primaryPhone(c)) || <span className="dim">—</span>}</td>
                        <td className="num hide-sm">{priceRange(c) || <span className="dim">—</span>}</td>
                        <td className="hide-sm">{userName(s, c.agentId).split(' ')[0]}</td>
                        <td><span className={'when' + (!c.lastComm && c.stage === 'Lead' ? ' late' : c.lastComm && daysSince(c.lastComm) >= 30 ? ' warn' : '')}>{c.lastComm ? ago(c.lastComm) : 'Never'}</span></td>
                        <td className="hide-sm">{t ? <span className={'when' + dueTone(t.due)}>{t.type} · {due(t.due)}</span> : <span className="dim">—</span>}</td>
                        <td className="when hide-sm">{ago(c.created)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty big"><Icon name="people" size={34} /><div>{s.contacts.length ? 'No people match this list right now.' : 'No people yet. Click + to add someone, or import a CSV in Admin.'}</div></div>
          )}
        </div>
      </section>
    </div>
  );
}

/* Call mode: work down a list one person at a time, logging each call. */
export function CallMode({ ids, onClose }) {
  const { s, dispatch, toast } = useApp();
  const [i, setI] = useState(0);
  const [outcome, setOutcome] = useState('');
  const [note, setNote] = useState('');
  const [follow, setFollow] = useState(null);
  const [log, setLog] = useState([]);
  const c = s.contacts.find((x) => x.id === ids[i]);
  const next = () => { setOutcome(''); setNote(''); setFollow(null); setI(i + 1); };
  const save = () => {
    if (!outcome) return;
    dispatch({ type: 'activity/add', activity: act(c.id, 'call', note.trim() || outcome, { outcome, dir: 'out' }) });
    if (follow != null) dispatch({ type: 'task/save', task: { id: uid('t'), title: outcome === 'Talked' ? 'Follow up' : 'Try calling again', type: 'Call', due: at(follow, 10), contactId: c.id, done: false, agentId: c.agentId } });
    setLog([...log, outcome]); next();
  };
  if (!c || i >= ids.length) {
    const talked = log.filter((x) => x === 'Talked').length;
    return (
      <Modal title="Call session done" onClose={onClose} footer={<button className="btn primary" onClick={onClose}>Done</button>}>
        <div className="modal-b one"><p style={{ margin: 0 }}>You logged <b>{log.length}</b> {log.length === 1 ? 'call' : 'calls'} and talked to <b>{talked}</b> {talked === 1 ? 'person' : 'people'}.</p></div>
      </Modal>
    );
  }
  const acts = s.activities.filter((a) => a.contactId === c.id).slice(0, 3);
  const digits = primaryPhone(c).replace(/\D/g, '');
  return (
    <Modal wide title={`Calling ${i + 1} of ${ids.length}`} onClose={onClose}
      footer={<><button className="btn ghost left" onClick={next}>Skip</button><button className="btn ghost" onClick={onClose}>End session</button><button className="btn primary" disabled={!outcome} onClick={save}>Log call & next<Icon name="next" size={14} /></button></>}>
      <div className="callmode">
        <div className="call-who">
          <div className="row"><Avatar c={c} lg /><div className="grow"><div className="p-name">{fullName(c)}</div><div className="row" style={{ gap: 6, marginTop: 4 }}><StagePill stage={c.stage} /><span className="dim">{c.source} · {userName(s, c.agentId)}</span></div></div></div>
          <a className="call-number" href={'tel:' + digits}><Icon name="phone" size={18} />{phoneFmt(primaryPhone(c)) || 'No phone'}</a>
          <div className="dim" style={{ fontSize: 12.5 }}>{primaryEmail(c)}{c.lastComm ? ` · Last contact ${ago(c.lastComm)}` : ' · Never contacted'}</div>
          {c.background && <div className="callout">{c.background}</div>}
          <div className="label" style={{ marginTop: 6 }}>Recent</div>
          {acts.length ? acts.map((a) => <div key={a.id} className="mini-act"><span className="dim">{stamp(a.at)}</span> {a.body}</div>) : <div className="dim">No history.</div>}
        </div>
        <div className="call-log">
          <div className="label">Outcome</div>
          <div className="outcomes">{CALL_OUTCOMES.map((o) => <button key={o} className={'chip' + (outcome === o ? ' on' : '')} onClick={() => setOutcome(o)}>{o}</button>)}</div>
          <textarea id="call-note" className="input" placeholder="Call notes" value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="label">Follow-up task</div>
          <div className="chips">{[['None', null], ['Tomorrow', 1], ['3 days', 3], ['1 week', 7], ['30 days', 30]].map(([l, n]) => <button key={l} className={'chip' + (follow === n ? ' on' : '')} onClick={() => setFollow(n)}>{l}</button>)}</div>
          <div className="label">Stage</div>
          <ConfirmSelect key={c.id} id="call-stage" value={c.stage} onSave={(v) => { dispatch({ type: 'contact/update', id: c.id, patch: { stage: v } }); toast('Stage updated'); }}>{STAGES.map((x) => <option key={x}>{x}</option>)}</ConfirmSelect>
        </div>
      </div>
    </Modal>
  );
}
