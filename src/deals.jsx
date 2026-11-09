import { useApp, contactOf, userName, go, allDeals, gciOf } from './ctx.js';
import { Icon } from './ui.jsx';
import { PIPELINES, fullName, money, shortDate, dayDiff } from './lib.js';

const { useState } = React;
const sum = (a, f) => a.reduce((t, d) => t + f(d), 0);

export function Deals() {
  const { s, dispatch, open, toast } = useApp();
  const [pipe, setPipe] = useState('buyers');
  const [who, setWho] = useState('');
  const [dragId, setDragId] = useState(null);
  const [over, setOver] = useState(null);
  const stages = PIPELINES[pipe].stages;
  const every = allDeals(s);
  const deals = every.filter((d) => d.pipeline === pipe && (!who || d.agentId === who));
  const openDeals = deals.filter((d) => d.stage !== 'Closed');
  const drop = (stage) => {
    const d = every.find((x) => x.id === dragId);
    if (d && d.fromTx) toast('This stage comes from the transaction file — update the dates or status there');
    else if (d && (stage === 'Pending' || stage === 'Closed') && d.txId) toast('Add the acceptance date (or close the file) in the transaction file and the deal moves on its own');
    else if (d && d.stage !== stage) { dispatch({ type: 'deal/update', id: d.id, patch: { stage } }); toast(`Moved to ${stage}`); }
    setDragId(null); setOver(null);
  };
  return (
    <>
      <div className="toolbar">
        <div className="seg">{Object.entries(PIPELINES).map(([k, p]) => <button key={k} className={pipe === k ? 'on' : ''} onClick={() => setPipe(k)}>{p.name} <span className="dim num">{every.filter((d) => d.pipeline === k && d.stage !== 'Closed').length}</span></button>)}</div>
        <select id="deal-who" className="input auto" value={who} onChange={(e) => setWho(e.target.value)} aria-label="Agent"><option value="">All agents</option>{s.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
        <span className="grow" />
        <span className="muted" style={{ fontSize: 13 }}>Open: <b className="num fg">{money(sum(openDeals, (d) => d.price || 0))}</b> · <b className="num fg">{money(sum(openDeals, gciOf))}</b> GCI</span>
        <button className="btn primary" onClick={() => open({ kind: 'deal', pipeline: pipe })}><Icon name="plus" />Add Deal</button>
      </div>
      <div className="board">
        {stages.map((st) => {
          const col = deals.filter((d) => d.stage === st).sort((a, b) => b.stageSince.localeCompare(a.stageSince));
          return (
            <section key={st} className={'column' + (over === st ? ' over' : '')} aria-label={st}
              onDragOver={(e) => { e.preventDefault(); setOver(st); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null); }} onDrop={(e) => { e.preventDefault(); drop(st); }}>
              <div className="col-h">
                <div className="t">{st}<span className="n">{col.length}</span></div>
                <div className="m"><span className="num">{money(sum(col, (d) => d.price || 0))}</span><span className="num dim">{money(sum(col, gciOf))} GCI</span></div>
              </div>
              <div className="col-body">
                {col.map((d) => {
                  const c = contactOf(s, d.contactId); const days = -dayDiff(d.stageSince);
                  return (
                    <article key={d.id} className={'card' + (dragId === d.id ? ' dragging' : '') + (d.fromTx ? ' from-tx' : '')} draggable={!d.virtual}
                      title={d.fromTx ? 'Numbers and stage come from the transaction file' : undefined}
                      onDragStart={(e) => { setDragId(d.id); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', d.id); } catch (er) {} }}
                      onDragEnd={() => { setDragId(null); setOver(null); }} onClick={() => (d.virtual ? go('tx-' + d.txId) : open({ kind: 'deal', deal: s.deals.find((x) => x.id === d.id) }))}>
                      <div className="nm ellipsis">{d.txId && <Icon name="folder" size={12} />} {d.name}</div>
                      <div className="ad ellipsis">{c ? fullName(c) : 'No person'} · {userName(s, d.agentId).split(' ')[0]}</div>
                      <div className="ft"><span className="num">{money(d.price)}</span>{d.closeDate ? <span className={'when' + (st === 'Closed' ? '' : ' today')}>{st === 'Closed' ? 'Closed ' : 'Close '}{shortDate(d.closeDate)}</span> : <span className="dim">{days <= 0 ? 'Moved today' : days + 'd in stage'}</span>}</div>
                    </article>
                  );
                })}
                {!col.length && <div className="empty" style={{ padding: 16, fontSize: 12.5 }}>Drag a deal here</div>}
              </div>
            </section>
          );
        })}
      </div>
      <div className="dim" style={{ fontSize: 12.5 }}>Deals with a <Icon name="folder" size={12} /> transaction file take their price, commission, close date and stage from the file, and buyer and listing files show up here on their own. Moving a deal updates the person's stage too.</div>
    </>
  );
}
