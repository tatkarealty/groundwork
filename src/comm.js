// Sending email and texts from Groundwork (signed-in, live site only).
const { useState, useEffect } = React;
let cached = null, pending = null;

// { email, emailFrom, text, textNumber } once loaded; null in the local demo or while loading.
export function useComm(account) {
  const [st, setSt] = useState(cached);
  useEffect(() => {
    if (!account || cached) return;
    pending ||= fetch('/api/comm/status', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((d) => { cached = d; pending = null; return d; });
    pending.then(setSt);
  }, [account?.email]);
  return account ? st : null;
}

export async function sendComm(kind, body) {
  const r = await fetch('/api/comm/' + kind, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || (kind === 'text' ? 'The text didn’t send.' : 'The email didn’t send.'));
  return d.activity;
}

export const optedOut = (s, phone) => { const d = String(phone || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); return (s.optouts || []).some((o) => o.id === d); };

export const TEXT_STATUS = { queued: 'Sending', sending: 'Sending', accepted: 'Sending', sent: 'Sent', delivered: 'Delivered', undelivered: 'Not delivered', failed: 'Failed', read: 'Read' };
