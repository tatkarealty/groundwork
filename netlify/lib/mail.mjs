// Outgoing email through Resend (resend.com). Optional: without RESEND_API_KEY and
// ESIGN_FROM set, Groundwork shows signing links to copy and send yourself.
export function makeMail({ key, from, fetchImpl = fetch }) {
  if (!key || !from) return null;
  return {
    from,
    async send({ to, subject, html, text, replyTo, attachments, from: fromOverride, bcc, headers }) {
      const r = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: fromOverride || from, to: [to], subject, html, text, ...(bcc ? { bcc: [bcc] } : {}), ...(replyTo ? { reply_to: replyTo } : {}), ...(attachments?.length ? { attachments } : {}), ...(headers ? { headers } : {}) }),
      });
      if (!r.ok) { console.error('mail failed', r.status, (await r.text()).slice(0, 200)); return false; }
      return true;
    },
  };
}

// Sender names. Groundwork's sending address comes from ESIGN_FROM ("Name <address>" or a bare address).
export const fromAddress = (from) => ((String(from || '').match(/<([^>]+)>/) || [, String(from || '').trim()])[1] || '').trim();
const senderName = (n) => String(n || '').replace(/[\r\n]+/g, ' ').replace(/[<>"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 70);
// Emails sent for a company (signing, reviews, bookings): "Desert Sky Homes via Groundwork <…>".
export const viaGroundwork = (name, from) => { const a = fromAddress(from); const n = senderName(name); return a ? `${n && n !== 'Groundwork' ? n + ' via Groundwork' : 'Groundwork'} <${a}>` : from; };
// Account emails (welcome, password, trial, billing): "Groundwork <…>".
export const groundworkFrom = (from) => { const a = fromAddress(from); return a ? `Groundwork <${a}>` : from; };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function emailHtml({ heading, lines, button, url, footer }) {
  return `<!doctype html><html><body style="margin:0;background:#f3f5f7;font-family:Arial,Helvetica,sans-serif;color:#1d232a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:10px;border:1px solid #e3e7eb">
<tr><td style="background:#0c0e11;border-radius:10px 10px 0 0;padding:16px 24px;color:#fff;font-weight:bold;font-size:15px"><span style="display:inline-block;width:14px;height:4px;background:#0099d7;vertical-align:middle;margin-right:8px"></span>Groundwork</td></tr>
<tr><td style="padding:26px 24px 8px"><h1 style="margin:0 0 14px;font-size:19px">${esc(heading)}</h1>
${lines.map((l) => `<p style="margin:0 0 12px;font-size:14.5px;line-height:1.5">${esc(l)}</p>`).join('')}
${url ? `<p style="margin:20px 0 22px"><a href="${esc(url)}" style="background:#0099d7;color:#fff;text-decoration:none;padding:12px 22px;border-radius:7px;font-weight:bold;font-size:15px;display:inline-block">${esc(button)}</a></p>` : ''}
</td></tr>
<tr><td style="padding:0 24px 22px;font-size:12px;color:#6b7580;line-height:1.5">${esc(footer || '')}</td></tr>
</table></td></tr></table></body></html>`;
}
export const emailText = ({ heading, lines, button, url, footer }) => [heading, '', ...lines, '', url ? `${button}: ${url}` : '', '', footer || ''].join('\n');
