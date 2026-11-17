// The agent's own Outlook or Google calendar, through the mailbox they connected:
// busy times (so booking links never offer a slot they're already booked in) and new
// events (so a booking shows up where they already look).
import { accessToken } from './mail-core.mjs';

// Whether this mailbox connection includes calendar permission.
export const hasCalendar = (mb) => !!mb && (mb.provider === 'microsoft' ? /Calendars\.ReadWrite/i.test(mb.scope || '') : /calendar/i.test(mb.scope || ''));

// Busy intervals [{ start, end }] (ms) between two times. Throws if the calendar can't be read.
export async function busyTimes(ctx, mb, from, to, fetchImpl = fetch) {
  const token = await accessToken({ ...ctx, mb, fetchImpl });
  if (mb.provider === 'microsoft') {
    const out = [];
    let url = `https://graph.microsoft.com/v1.0/me/calendarView?startDateTime=${new Date(from).toISOString()}&endDateTime=${new Date(to).toISOString()}&$select=start,end,showAs,isCancelled&$top=200`;
    for (let i = 0; url && i < 5; i++) {
      const r = await fetchImpl(url, { headers: { Authorization: 'Bearer ' + token, Prefer: 'outlook.timezone="UTC"' } });
      if (!r.ok) throw new Error('Outlook calendar ' + r.status);
      const d = await r.json();
      for (const e of d.value || []) if (!e.isCancelled && e.showAs !== 'free') out.push({ start: Date.parse(e.start.dateTime + 'Z'), end: Date.parse(e.end.dateTime + 'Z') });
      url = d['@odata.nextLink'] || null;
    }
    return out;
  }
  const r = await fetchImpl('https://www.googleapis.com/calendar/v3/freeBusy', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ timeMin: new Date(from).toISOString(), timeMax: new Date(to).toISOString(), items: [{ id: 'primary' }] }) });
  if (!r.ok) throw new Error('Google calendar ' + r.status);
  const d = await r.json();
  return (d.calendars?.primary?.busy || []).map((b) => ({ start: Date.parse(b.start), end: Date.parse(b.end) }));
}

// Adds the booking to the agent's calendar with the client as a guest. Returns the event id or null.
export async function addEvent(ctx, mb, ev, fetchImpl = fetch) {
  const token = await accessToken({ ...ctx, mb, fetchImpl });
  const iso = (t) => new Date(t).toISOString();
  if (mb.provider === 'microsoft') {
    const r = await fetchImpl('https://graph.microsoft.com/v1.0/me/events', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({
      subject: ev.title, body: { contentType: 'text', content: ev.notes || '' }, start: { dateTime: iso(ev.start).slice(0, 19), timeZone: 'UTC' }, end: { dateTime: iso(ev.end).slice(0, 19), timeZone: 'UTC' },
      location: { displayName: ev.location || '' }, attendees: ev.guest ? [{ emailAddress: { address: ev.guest.email, name: ev.guest.name }, type: 'required' }] : [],
    }) });
    if (!r.ok) throw new Error('Outlook event ' + r.status);
    return (await r.json()).id || null;
  }
  const r = await fetchImpl('https://www.googleapis.com/calendar/v3/calendars/primary/events?sendUpdates=none', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({
    summary: ev.title, description: ev.notes || '', location: ev.location || '', start: { dateTime: iso(ev.start) }, end: { dateTime: iso(ev.end) },
    attendees: ev.guest ? [{ email: ev.guest.email, displayName: ev.guest.name }] : [],
  }) });
  if (!r.ok) throw new Error('Google event ' + r.status);
  return (await r.json()).id || null;
}

export async function removeEvent(ctx, mb, id, fetchImpl = fetch) {
  const token = await accessToken({ ...ctx, mb, fetchImpl });
  const url = mb.provider === 'microsoft' ? `https://graph.microsoft.com/v1.0/me/events/${encodeURIComponent(id)}` : `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(id)}?sendUpdates=none`;
  await fetchImpl(url, { method: 'DELETE', headers: { Authorization: 'Bearer ' + token } });
}
