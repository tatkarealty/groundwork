import { useApp, go, contactOf, userName, dueTone } from './ctx.js';
import { Icon } from './ui.jsx';
import { TASK_TYPES, fullName, phoneFmt, primaryPhone, due, dayDiff, time, sameDay, startOfDay, DAY, iso } from './lib.js';

const { useState } = React;

export function TaskRow({ t, showPerson = true }) {
  const { s, dispatch, open } = useApp();
  const c = contactOf(s, t.contactId);
  return (
    <div className={'li' + (t.done ? ' done' : '')}>
      <button className={'task-check' + (t.done ? ' done' : '')} onClick={() => dispatch({ type: 'task/toggle', id: t.id })} aria-label={t.done ? 'Mark not done' : 'Mark done'}><Icon name="check" size={12} stroke={3} /></button>
      <span className="ttype hide-sm">{t.type}</span>
      <div className="grow" style={{ cursor: 'pointer' }} onClick={() => open({ kind: 'task', task: t })}>
        <div className="t-title ellipsis">{t.title}{t.runId && <span className="pill xs" style={{ marginLeft: 6 }}>Plan</span>}</div>
        {showPerson && c && <div className="dim ellipsis" style={{ fontSize: 12.5 }}><a href={'#person-' + c.id} onClick={(e) => e.stopPropagation()} className="plain">{fullName(c)}</a>{primaryPhone(c) && ' · ' + phoneFmt(primaryPhone(c))}{t.agentId !== s.me && ' · ' + userName(s, t.agentId)}</div>}
      </div>
      <span className={'when' + (t.done ? '' : dueTone(t.due))}>{due(t.due)}</span>
    </div>
  );
}

export function Tasks() {
  const { s, open } = useApp();
  const [view, setView] = useState('open');
  const [type, setType] = useState('All');
  const [who, setWho] = useState(s.me);
  const all = s.tasks.filter((t) => (view === 'open' ? !t.done : t.done) && (type === 'All' || t.type === type) && (!who || t.agentId === who));
  const groups = view === 'open'
    ? [['Overdue', (t) => dayDiff(t.due) < 0], ['Today', (t) => dayDiff(t.due) === 0], ['Tomorrow', (t) => dayDiff(t.due) === 1], ['Next 7 days', (t) => dayDiff(t.due) > 1 && dayDiff(t.due) <= 7], ['Later', (t) => dayDiff(t.due) > 7]]
    : [['Completed', () => true]];
  const callIds = [...new Set(all.filter((t) => t.type === 'Call' && dayDiff(t.due) <= 0 && t.contactId).map((t) => t.contactId))];
  return (
    <>
      <div className="toolbar">
        <div className="seg"><button className={view === 'open' ? 'on' : ''} onClick={() => setView('open')}>Open</button><button className={view === 'done' ? 'on' : ''} onClick={() => setView('done')}>Completed</button></div>
        <select id="task-who" className="input auto" value={who} onChange={(e) => setWho(e.target.value)} aria-label="Agent"><option value="">Everyone</option>{s.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
        <div className="chips">{['All', ...TASK_TYPES].map((k) => <button key={k} className={'chip' + (type === k ? ' on' : '')} onClick={() => setType(k)}>{k}</button>)}</div>
        <span className="grow" />
        {view === 'open' && callIds.length > 0 && <button className="btn" onClick={() => open({ kind: 'call', ids: callIds })}><Icon name="phone" />Call due ({callIds.length})</button>}
        <button className="btn primary" onClick={() => open({ kind: 'task' })}><Icon name="plus" />Add Task</button>
      </div>
      {groups.map(([label, f]) => {
        const ts = all.filter(f).sort((a, b) => (view === 'open' ? a.due.localeCompare(b.due) : (b.doneAt || '').localeCompare(a.doneAt || '')));
        if (!ts.length) return null;
        return (
          <div className="panel" key={label}>
            <div className="panel-h"><h2 style={label === 'Overdue' ? { color: 'var(--bad)' } : null}>{label}</h2><span className="sub">{ts.length}</span></div>
            <div className="list">{ts.map((t) => <TaskRow key={t.id} t={t} />)}</div>
          </div>
        );
      })}
      {!all.length && <div className="panel empty">{view === 'open' ? 'No open tasks.' : 'Nothing completed yet.'}</div>}
    </>
  );
}

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export function Calendar() {
  const { s, open } = useApp();
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [day, setDay] = useState(() => startOfDay());
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const gridStart = new Date(first); gridStart.setDate(1 - first.getDay());
  const cells = Array.from({ length: 42 }, (_, i) => { const d = new Date(gridStart); d.setDate(gridStart.getDate() + i); return d; });
  const apptsOn = (d) => s.appts.filter((a) => sameDay(a.start, d)).sort((a, b) => a.start.localeCompare(b.start));
  const tasksOn = (d) => s.tasks.filter((t) => !t.done && sameDay(t.due, d));
  const shift = (n) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  const selAppts = apptsOn(day); const selTasks = tasksOn(day);
  return (
    <div className="cal-layout">
      <div className="panel">
        <div className="panel-h">
          <h2>{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h2>
          <div className="end">
            <button className="icon-btn" onClick={() => shift(-1)} aria-label="Previous month"><Icon name="back" /></button>
            <button className="btn sm" onClick={() => { const d = new Date(); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); setDay(startOfDay()); }}>Today</button>
            <button className="icon-btn" onClick={() => shift(1)} aria-label="Next month"><Icon name="next" /></button>
          </div>
        </div>
        <div className="cal">
          {WD.map((w) => <div key={w} className="cal-wd">{w}</div>)}
          {cells.map((d) => {
            const ap = apptsOn(d); const tk = tasksOn(d).length;
            const cls = ['cal-day', d.getMonth() !== month.getMonth() ? 'out' : '', sameDay(d, Date.now()) ? 'today' : '', sameDay(d, day) ? 'sel' : ''].join(' ');
            return (
              <button key={d.toISOString()} className={cls} onClick={() => setDay(d.getTime())} aria-label={d.toDateString()}>
                <span className="cal-n">{d.getDate()}</span>
                {ap.slice(0, 2).map((a) => <span key={a.id} className="cal-ev">{time(a.start).replace(':00', '')} {a.title}</span>)}
                {ap.length > 2 && <span className="cal-more">+{ap.length - 2} more</span>}
                {tk > 0 && <span className="cal-tasks">{tk} task{tk > 1 ? 's' : ''}</span>}
              </button>
            );
          })}
        </div>
      </div>
      <div className="panel">
        <div className="panel-h"><h2>{new Date(day).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</h2><div className="end"><button className="btn sm" onClick={() => open({ kind: 'appt', date: iso(day) })}><Icon name="plus" size={14} />Appointment</button></div></div>
        <div className="label pad">Appointments</div>
        {selAppts.length ? <div className="list">{selAppts.map((a) => { const c = contactOf(s, a.contactId); return (
          <div className="li click" key={a.id} onClick={() => open({ kind: 'appt', appt: a })}>
            <span className="when" style={{ width: 64 }}>{time(a.start)}</span>
            <div className="grow"><div className="ellipsis">{a.title}</div><div className="dim ellipsis" style={{ fontSize: 12.5 }}>{c ? fullName(c) : ''}{a.location ? ' · ' + a.location : ''}</div></div>
            <span className="pill xs">{a.type}</span>
          </div>); })}</div> : <div className="empty">No appointments.</div>}
        <div className="label pad">Tasks due</div>
        {selTasks.length ? <div className="list">{selTasks.map((t) => <TaskRow key={t.id} t={t} />)}</div> : <div className="empty">No tasks due.</div>}
      </div>
    </div>
  );
}
