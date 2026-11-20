import { useComm, sendComm, TEXT_STATUS, optedOut, isEscrowEmail } from './comm.js';
import { Clamp } from './person.jsx';
import { useApp, go, contactOf } from './ctx.js';
import { Icon, Avatar, StagePill, Menu } from './ui.jsx';
import { fullName, phoneFmt, primaryPhone, primaryEmail, stamp, fill } from './lib.js';
import { act } from './store.js';

const { useState, useEffect, useRef } = React;

export function Inbox({ sel }) {
  const { s, dispatch, toast } = useApp();
  const [tab, setTab] = useState('all');
  // Conversations with the person. Emails about them to other people (open escrow) stay on their profile.
  const msgs = s.activities.filter((a) => (a.type === 'text' || a.type === 'email') && !isEscrowEmail(a));
  const threads = [...new Set(msgs.map((m) => m.contactId))]
    .map((id) => ({ c: contactOf(s, id), last: msgs.filter((m) => m.contactId === id).sort((a, b) => b.at.localeCompare(a.at))[0] }))
    .filter((t) => t.c && (tab === 'all' || (tab === 'unread' ? t.c.unread : t.c.agentId === s.me)))
    .sort((a, b) => b.last.at.localeCompare(a.last.at));
  const cur = sel ? contactOf(s, sel) : null;
  useEffect(() => { if (cur?.unread) dispatch({ type: 'contact/read', id: cur.id }); }, [sel]);

  return (
    <div className={'inbox' + (cur ? ' has-sel' : '')}>
      <div className="panel threads">
        <div className="panel-h"><div className="seg">{[['all', 'All'], ['unread', 'Unread'], ['mine', 'Mine']].map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div></div>
        {threads.length ? threads.map(({ c, last }) => (
          <button key={c.id} className={'thread' + (cur?.id === c.id ? ' on' : '') + (c.unread ? ' unread' : '')} onClick={() => go('inbox-' + c.id)}>
            <Avatar c={c} sm />
            <span className="grow" style={{ minWidth: 0 }}>
              <span className="row" style={{ gap: 6 }}><span className="ellipsis grow nm">{fullName(c)}</span><span className="when">{stamp(last.at)}</span></span>
              <span className="ellipsis prev">{last.dir === 'out' ? 'You: ' : ''}{last.subject ? last.subject + ' — ' : ''}{last.body}</span>
            </span>
          </button>
        )) : <div className="empty">No conversations.</div>}
      </div>
      {cur ? <Thread c={cur} /> : <div className="panel empty thread-empty">Pick a conversation.</div>}
    </div>
  );
}

function Thread({ c }) {
  const { s, dispatch, toast, account } = useApp();
  const comm = useComm(account);
  const [sending, setSending] = useState(false);
  const [mode, setMode] = useState(primaryPhone(c) ? 'text' : 'email');
  const [body, setBody] = useState('');
  const [subject, setSubject] = useState('');
  const end = useRef(null);
  const msgs = s.activities.filter((a) => a.contactId === c.id && (a.type === 'text' || a.type === 'email') && !isEscrowEmail(a)).sort((a, b) => a.at.localeCompare(b.at));
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs.length, c.id]);
  const agent = s.users.find((u) => u.id === c.agentId);
  const dest = mode === 'text' ? c.phones?.[0]?.v : c.emails?.[0]?.v;
  const live = !!(dest && (mode === 'text' ? comm?.text : comm?.email));
  const blocked = live && mode === 'text' && optedOut(s, dest);
  const send = async () => {
    if (!body.trim() || blocked) return;
    if (live) {
      if (mode === 'email' && !subject.trim()) { toast('Add a subject'); return; }
      setSending(true);
      try { const activity = await sendComm(mode, { contactId: c.id, to: dest, body: body.trim(), subject: subject.trim() }); dispatch({ type: 'activity/add', activity }); setBody(''); setSubject(''); toast(mode === 'text' ? 'Text sent' : 'Email sent'); }
      catch (e) { toast(e.message); }
      setSending(false); return;
    }
    dispatch({ type: 'activity/add', activity: act(c.id, mode, body.trim(), { dir: 'out', by: s.me, subject: mode === 'email' ? subject : undefined }) });
    setBody(''); setSubject(''); toast('Reply logged');
  };
  return (
    <div className="panel convo">
      <div className="panel-h">
        <button className="icon-btn back-sm" onClick={() => go('inbox')} aria-label="Back to conversations"><Icon name="back" /></button>
        <Avatar c={c} sm />
        <div className="grow" style={{ minWidth: 0 }}><a href={'#person-' + c.id} className="plain"><b>{fullName(c)}</b></a><div className="dim ellipsis" style={{ fontSize: 12 }}>{phoneFmt(primaryPhone(c))}{primaryEmail(c) && ' · ' + primaryEmail(c)}</div></div>
        <StagePill stage={c.stage} />
      </div>
      <div className="bubbles">
        {msgs.map((m) => (
          <div key={m.id} className={'bubble ' + (m.dir === 'in' ? 'in' : 'out') + (m.type === 'email' ? ' email' : '')}>
            {m.type === 'email' && <div className="b-subj"><Icon name="mail" size={12} /> {m.subject || 'Email'}</div>}
            {m.type === 'email' && m.dir === 'out' && m.to && <div className="b-to">To: {m.to}</div>}
            <Clamp text={m.body} full={m.full} />
            <div className="b-meta">{stamp(m.at)}{m.type === 'text' && m.sent && m.status ? ' · ' + (TEXT_STATUS[m.status] || m.status) : ''}</div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className="composer">
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <div className="seg"><button className={mode === 'text' ? 'on' : ''} onClick={() => setMode('text')}>Text</button><button className={mode === 'email' ? 'on' : ''} onClick={() => setMode('email')}>Email</button></div>
          <Menu label="Templates" icon="note" items={s.templates.filter((t) => t.kind.toLowerCase() === mode).map((t) => ({ label: t.name, onClick: () => { setBody(fill(t.body, c, agent)); if (t.subject) setSubject(t.subject); } }))} />
        </div>
        {mode === 'email' && <input id="ib-subject" className="input" placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />}
        <textarea id="ib-body" className="input" placeholder={`Reply to ${c.first}…`} value={body} onChange={(e) => setBody(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send(); }} />
        {blocked && <div className="banner warn-banner">{c.first || 'This person'} replied STOP, so texts to them are blocked.</div>}
        <div className="row"><span className="dim grow" style={{ fontSize: 12 }}>{live ? `Sends to ${mode === 'text' ? phoneFmt(dest) : dest}${mode === 'text' && comm.textNumber ? ' from ' + phoneFmt(comm.textNumber) : ''}. Replies to texts land here.` : !dest ? `No ${mode === 'text' ? 'phone' : 'email'} on file — logs only.` : `${mode === 'text' ? 'Texting' : 'Email'} isn’t set up yet — logs only.`}</span><button className="btn primary" id="ib-send" disabled={!body.trim() || sending || blocked} onClick={send}>{live ? (sending ? 'Sending…' : 'Send') : 'Log reply'}</button></div>
      </div>
    </div>
  );
}
