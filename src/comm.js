// Sending email and texts from Groundwork (signed-in, live site only).
const { useState, useEffect } = React;
let cached = null, pending = null;
const subs = new Set();
// Re-check after connecting or disconnecting a mailbox.
export async function refreshComm() {
  cached = null;
  pending = fetch('/api/comm/status', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((d) => { cached = d; pending = null; return d; });
  const d = await pending; subs.forEach((f) => f(d)); return d;
}
// Uploads one attachment to the sender's private folder; returns { path, name, size, type }.
export async function uploadAttachment(file) {
  const r = await fetch('/api/comm/attach', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fileName: file.name, size: file.size, type: file.type }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'The file didn’t upload.');
  const form = new FormData(); form.append('cacheControl', '3600'); form.append('', file);
  const put = await fetch(d.uploadUrl, { method: 'PUT', body: form, headers: { 'x-upsert': 'false' } });
  if (!put.ok) throw new Error(`${file.name} didn’t upload. Try again.`);
  return { path: d.path, name: file.name, size: file.size, type: file.type || 'application/octet-stream' };
}

// { email, emailFrom, text, textNumber, voice, phone: { number, cell } } once loaded; null in the local demo or while loading.
export function useComm(account) {
  const [st, setSt] = useState(cached);
  useEffect(() => { subs.add(setSt); return () => subs.delete(setSt); }, []);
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
  if (!r.ok) throw new Error(d.error || (kind === 'text' ? 'The text didn’t send.' : kind === 'call' ? 'The call didn’t start.' : 'The email didn’t send.'));
  return d.outbox ? { outbox: d.outbox } : d.activity;
}

export const optedOut = (s, phone) => { const d = String(phone || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); return (s.optouts || []).some((o) => o.id === d); };

export const TEXT_STATUS = { queued: 'Sending', sending: 'Sending', accepted: 'Sending', sent: 'Sent', delivered: 'Delivered', undelivered: 'Not delivered', failed: 'Failed', read: 'Read' };

// An email about the client that went to other people (title, lender, the other agent), not to them.
export const isEscrowEmail = (a) => a?.type === 'email' && (a.escrow || (a.txId && /^open escrow/i.test(a.subject || '')));
