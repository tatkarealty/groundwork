// Business phone numbers through Twilio: each user can have their own local number for
// texting and calling. Calls ring the user's cell phone; the lead only ever sees the
// business number.
//
//   phone/<digits>  (global blob)  → { org, email, sid, number }   routes incoming texts/calls
//   users[email].bizNumber / .bizSid / .cell                         the user's number and cell
const API = (sid) => `https://api.twilio.com/2010-04-01/Accounts/${sid}`;
export const digits = (v) => String(v || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
export const e164 = (v) => { const d = digits(v); return d.length === 10 ? '+1' + d : d.length > 10 ? '+' + d : null; };
export const phoneKey = (n) => 'phone/' + digits(n);
const xml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
export const sayable = (s) => String(s || '').replace(/[^\p{L}\p{N} .,'-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);

export function makeTwilio({ sid, token, service, from, fetchImpl = fetch }) {
  if (!sid || !token) return null;
  const auth = 'Basic ' + Buffer.from(sid + ':' + token).toString('base64');
  const call = async (method, path, params) => {
    const qs = params && method === 'GET' ? '?' + new URLSearchParams(params) : '';
    const r = await fetchImpl(API(sid) + path + qs, { method, headers: { Authorization: auth, ...(method === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) }, body: method === 'POST' ? new URLSearchParams(params) : undefined });
    if (method === 'DELETE' && (r.status === 204 || r.status === 404)) return {};
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.message || `Twilio error ${r.status}`), { status: r.status >= 500 ? 502 : 400, code: d.code });
    return d;
  };
  return {
    service: service || null,
    shared: from ? e164(from) : null,
    call,
    async searchNumbers(area) {
      const d = await call('GET', '/AvailablePhoneNumbers/US/Local.json', { AreaCode: area, SmsEnabled: 'true', VoiceEnabled: 'true', PageSize: '12' });
      return (d.available_phone_numbers || []).map((n) => ({ number: n.phone_number, locality: n.locality || '', region: n.region || '' }));
    },
    async buyNumber(number, { site, label }) {
      const d = await call('POST', '/IncomingPhoneNumbers.json', { PhoneNumber: number, FriendlyName: label.slice(0, 64), SmsUrl: site + '/api/twilio/sms', SmsMethod: 'POST', VoiceUrl: site + '/api/twilio/voice', VoiceMethod: 'POST' });
      // Numbers join the Messaging Service so they're covered by its A2P 10DLC texting registration.
      if (service) await fetchImpl(`https://messaging.twilio.com/v1/Services/${service}/PhoneNumbers`, { method: 'POST', headers: { Authorization: auth, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ PhoneNumberSid: d.sid }) }).catch(() => {});
      return { sid: d.sid, number: d.phone_number };
    },
    releaseNumber: (numSid) => call('DELETE', `/IncomingPhoneNumbers/${numSid}.json`),
    async sendText({ from: fromNum, to, body, callback }) {
      const p = { To: to, Body: body, ...(callback ? { StatusCallback: callback } : {}) };
      if (fromNum) p.From = fromNum; else if (service) p.MessagingServiceSid = service; else p.From = e164(from);
      try { const d = await call('POST', '/Messages.json', p); return { sid: d.sid, status: d.status }; }
      catch (e) {
        const known = { 21610: 'This number has replied STOP, so texts to it are blocked.', 21211: 'That phone number isn’t valid.', 21614: 'That number can’t receive texts (it may be a landline).', 30007: 'The carrier blocked the message.', 30034: 'Texting isn’t registered with the carriers yet (A2P 10DLC), so this text was blocked.', 21408: 'Texting to that country isn’t turned on.' };
        throw Object.assign(new Error(known[e.code] || e.message || 'The text didn’t send.'), { status: 400, code: e.code });
      }
    },
    // Rings the agent's cell; when they answer, Twilio fetches `url` to connect the lead.
    async startCall({ agentCell, bizNumber, url, statusUrl }) {
      const d = await call('POST', '/Calls.json', { To: agentCell, From: bizNumber, Url: url, Method: 'POST', StatusCallback: statusUrl, StatusCallbackMethod: 'POST', StatusCallbackEvent: 'completed', Timeout: '25' });
      return { sid: d.sid, status: d.status };
    },
    async recording(recSid) {
      const r = await fetchImpl(`${API(sid)}/Recordings/${recSid}.mp3`, { headers: { Authorization: auth } });
      return r.ok ? r : null;
    },
  };
}

/* ---------- TwiML ---------- */
export const twiml = (inner = '') => new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${inner}</Response>`, { status: 200, headers: { 'Content-Type': 'text/xml', 'Cache-Control': 'no-store' } });
const VOICE = 'Polly.Joanna';
export const say = (text) => `<Say voice="${VOICE}">${xml(text)}</Say>`;
export const dial = ({ callerId, action, number, whisperUrl, timeout = 22 }) =>
  `<Dial callerId="${xml(callerId)}" action="${xml(action)}" method="POST" timeout="${timeout}" answerOnBridge="true"><Number${whisperUrl ? ` url="${xml(whisperUrl)}" method="POST"` : ''}>${xml(number)}</Number></Dial>`;
export const record = ({ action, max = 120 }) => `<Record action="${xml(action)}" method="POST" maxLength="${max}" playBeep="true" trim="trim-silence" />`;
export const hangup = () => '<Hangup/>';

// Gives a user's number back to Twilio (so it stops costing money) and forgets its routing.
export async function releaseUserNumber(tw, store, user) {
  if (!user?.bizNumber) return false;
  if (tw && user.bizSid) await tw.releaseNumber(user.bizSid).catch((e) => console.error('release number', user.bizNumber, e.message));
  await store.delete(phoneKey(user.bizNumber)).catch(() => {});
  return true;
}
