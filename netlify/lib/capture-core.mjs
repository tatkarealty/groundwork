// Public lead pages (/p/<slug>) and booking links (/b/<slug>). No sign-in: anyone with the
// link can view the page and send a lead or book a time. Everything they send lands in
// that company's CRM only.
import { createHmac, createHash, timingSafeEqual } from 'node:crypto';
import { leadPageHtml, bookingPageHtml, messagePageHtml, openSlots, fmtWhen, tzLabel, ACCENTS, SLUG } from '../../src/capture.js';
import { normalize, applyLead } from './intake.mjs';
import { act } from '../../src/store.js';
import { uid } from '../../src/lib.js';
import { emailHtml, emailText } from './mail.mjs';

const str = (v, max = 500) => (v == null ? '' : String(v).trim().slice(0, max));
const low = (e) => String(e || '').toLowerCase();
const html = (body, status = 200, headers = {}) => new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', ...headers } });
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const cancelMac = (secret, id) => createHmac('sha256', 'cancel|' + secret).update(id).digest('base64url').slice(0, 32);
const sameStr = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

async function limited(store, ip, n = 12) {
  if (!store) return false;
  const k = 'rlpub/' + createHash('sha256').update(String(ip || 'none')).digest('hex').slice(0, 24);
  const hour = Math.floor(Date.now() / 3600e3);
  const r = (await store.get(k, { type: 'json' })) || {};
  const count = r.hour === hour ? r.n + 1 : 1;
  await store.setJSON(k, { hour, n: count });
  return count > n;
}

// Agent shown on the page: name and contact details from the CRM user record.
const agentOf = (rows, id) => { const u = rows.find((r) => r.kind === 'users' && r.id === id)?.data; return u ? { id: u.id, name: u.name, email: u.email, phone: u.phone || '' } : null; };

/* ---------------- lead pages ---------------- */
export async function handleLeadPage(req, sub, ctx) {
  const { db, company, base, store, hooks } = ctx;
  const [slug] = sub;
  if (!SLUG.test(slug || '')) return html(messagePageHtml('Page not found', 'Check the link and try again.'), 404);
  const pages = await db.list('leadpages');
  const page = pages.map((r) => r.data).find((p) => p.slug === slug);
  if (!page || !page.active) return html(messagePageHtml('Page not found', 'This page isn’t available right now.'), 404);
  const rows = [...(await db.list('users'))];
  const agent = agentOf(rows, page.agentId);
  const bookings = (await db.list('bookings')).map((r) => r.data);
  const bk = bookings.find((b) => b.agentId === page.agentId && b.active);
  if (req.method === 'GET') {
    return html(leadPageHtml(page, { agent, company, action: `${base}/p/${slug}`, bookingUrl: bk ? `${base}/b/${bk.slug}` : null }), 200, { 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' });
  }
  if (req.method !== 'POST') return json({ error: 'Not found.' }, 404);
  const data = await req.json().catch(() => null);
  if (!data) return json({ error: 'Send the form again.' }, 400);
  if (data.website) return json({ ok: true });
  if (await limited(store, ctx.ip)) return json({ error: 'Too many tries. Please wait a bit and try again.' }, 429);
  const answers = (page.form?.questions || []).map((q) => (data['q_' + q.id] && q.options.includes(data['q_' + q.id]) ? `${q.label}: ${data['q_' + q.id]}` : null)).filter(Boolean);
  if (page.form?.phone === 'required' && !str(data.phone)) return json({ error: 'Add your phone number.' }, 400);
  const lead = normalize({ first_name: str(data.first, 80), last_name: str(data.last, 80), email: str(data.email, 200), phone: str(data.phone, 40), message: [...answers, str(data.message, 3000)].filter(Boolean).join('\n'), source: page.source || 'Lead page', tags: page.tags || [], side: page.side, type: 'Form' });
  if (!lead.emails.length) return json({ error: 'Check your email address.' }, 400);
  const all = await db.all();
  const r = applyLead(all, lead, { name: page.title + ' page', source: page.source || 'Lead page', side: page.side, agentId: page.agentId, planId: page.planId || undefined });
  if (r.error) return json({ error: r.error }, 400);
  const fresh = { ...page, submissions: (page.submissions || 0) + 1, lastAt: new Date().toISOString() };
  await db.upsert([...r.upserts, { kind: 'leadpages', id: page.id, data: fresh }], 'page:' + slug);
  if (r.deletes.length) await db.remove(r.deletes);
  if (r.created && hooks) await hooks('lead.created', { contactId: r.id, via: 'lead page', page: page.title }).catch(() => {});
  return json({ ok: true }, 201);
}

/* ---------------- booking links ---------------- */
// ctx.calendar: optional { busy(agentEmail, from, to), add(agentEmail, ev), remove(agentEmail, id) } for Outlook/Google.
async function busyFor(ctx, bk, agent, from, to) {
  const appts = (await ctx.db.list('appts')).map((r) => r.data).filter((a) => a.agentId === bk.agentId && !a.cancelled);
  const mine = appts.map((a) => ({ start: Date.parse(a.start), end: Date.parse(a.start) + (Number(a.mins) || 60) * 60000 })).filter((x) => x.end > from && x.start < to);
  let ext = [];
  if (ctx.calendar && agent?.email) ext = await ctx.calendar.busy(agent.email, from, to).catch((e) => { console.error('calendar busy failed', e.message); return []; });
  return [...mine, ...ext];
}

export async function handleBooking(req, sub, ctx) {
  const { db, company, base, store, mail, secret, now = Date.now, hooks } = ctx;
  const [slug, action, token] = sub;
  if (!SLUG.test(slug || '')) return html(messagePageHtml('Page not found', 'Check the link and try again.'), 404);
  const bk = (await db.list('bookings')).map((r) => r.data).find((b) => b.slug === slug);
  if (!bk || !bk.active) return html(messagePageHtml('Booking link not available', 'This booking link isn’t taking appointments right now.'), 404);
  const users = await db.list('users');
  const agent = agentOf(users, bk.agentId);
  const accent = ACCENTS[bk.accent] || ACCENTS.blue;
  const typeOf = (id) => (bk.types || []).find((t) => t.id === id && t.name);

  if (!action && req.method === 'GET') return html(bookingPageHtml(bk, { agent, company, api: `${base}/b/${slug}` }), 200, { 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' });

  if (action === 'slots' && req.method === 'GET') {
    const type = typeOf(new URL(req.url).searchParams.get('type'));
    if (!type) return json({ error: 'Pick a meeting type.' }, 400);
    const t0 = now();
    const busy = await busyFor(ctx, bk, agent, t0, t0 + (Number(bk.days) || 21) * 864e5 + 864e5);
    return json({ days: openSlots(bk, type, busy, t0) });
  }

  // Cancel from the link in the confirmation email.
  if (action === 'cancel') {
    const [apptId, mac] = String(token || '').split('.');
    if (!apptId || !mac || !sameStr(mac, cancelMac(secret, apptId))) return html(messagePageHtml('Link not valid', 'This cancel link isn’t valid.', accent), 404);
    const row = await db.get('appts', apptId);
    const ap = row?.data;
    if (!ap) return html(messagePageHtml('Already cancelled', 'This appointment was already cancelled.', accent));
    const when = `${fmtWhen(Date.parse(ap.start), bk.tz, { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })} (${tzLabel(bk.tz)})`;
    if (req.method === 'GET') return html(messagePageHtml('Cancel this appointment?', `${ap.title}, ${when}.`, accent, `<form method="post" style="margin-top:18px"><button class="btn" type="submit" style="width:100%">Yes, cancel it</button></form>`));
    if (Date.parse(ap.start) < now()) return html(messagePageHtml('Too late to cancel', 'This appointment has already started. Call or email to let them know.', accent));
    // The appointment comes off the calendar; the person's history keeps a note of it.
    await db.remove([{ kind: 'appts', id: ap.id }]);
    if (ap.contactId) { const note = act(ap.contactId, 'appt', `Cancelled online: ${ap.title}, ${when}`, { by: null }); await db.upsert([{ kind: 'activities', id: note.id, data: note }], 'booking:' + slug); }
    if (ap.extEventId && ctx.calendar && agent?.email) await ctx.calendar.remove(agent.email, ap.extEventId).catch(() => {});
    if (mail && agent?.email) await mail.send({ to: agent.email, subject: `Cancelled: ${ap.title}`, ...both({ heading: 'A booking was cancelled', lines: [`${ap.title}`, when, 'The time is open again on your booking link.'], footer: 'Sent by Groundwork.' }) }).catch(() => {});
    if (hooks) await hooks('appointment.cancelled', { appointmentId: ap.id, contactId: ap.contactId || null }).catch(() => {});
    return html(messagePageHtml('Appointment cancelled', `${ap.title}, ${when}, is cancelled. ${agent?.name || 'They'} will be notified.`, accent));
  }

  if (!action && req.method === 'POST') {
    const data = await req.json().catch(() => null);
    if (!data) return json({ error: 'Send the form again.' }, 400);
    if (data.website) return json({ ok: true });
    if (await limited(store, ctx.ip, 8)) return json({ error: 'Too many tries. Please wait a bit and try again.' }, 429);
    const type = typeOf(data.type);
    const start = Number(data.start);
    if (!type || !Number.isFinite(start)) return json({ error: 'Pick a time.' }, 400);
    if (!str(data.phone)) return json({ error: 'Add your phone number.' }, 400);
    const t0 = now();
    const busy = await busyFor(ctx, bk, agent, t0, t0 + (Number(bk.days) || 21) * 864e5 + 864e5);
    const open = openSlots(bk, type, busy, t0).some((d) => d.times.includes(start));
    if (!open) return json({ error: 'That time was just taken. Pick another.' }, 409);
    const notes = str(data.notes, 2000);
    const lead = normalize({ first_name: str(data.first, 80), last_name: str(data.last, 80), email: str(data.email, 200), phone: str(data.phone, 40), message: `Booked ${type.name} for ${fmtWhen(start, bk.tz, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}${notes ? '\nNotes: ' + notes : ''}`, source: bk.source || 'Booking link', side: bk.side, type: 'Booking' });
    if (!lead.emails.length) return json({ error: 'Check your email address.' }, 400);
    const r = applyLead(await db.all(), lead, { name: 'Booking link', source: bk.source || 'Booking link', side: bk.side, agentId: bk.agentId, planId: bk.planId || undefined });
    if (r.error) return json({ error: r.error }, 400);
    const name = [lead.first, lead.last].filter(Boolean).join(' ') || lead.emails[0];
    const ap = { id: uid('ap'), title: `${type.name} — ${name}`, type: /tour|show/i.test(type.name) ? 'Showing' : /list|sell/i.test(type.name) ? 'Listing Appointment' : /buy|consult/i.test(type.name) ? 'Buyer Consult' : 'Meeting', start: new Date(start).toISOString(), mins: Number(type.mins) || 30, contactId: r.id, location: type.location || '', agentId: bk.agentId, booked: true, notes };
    const when = `${fmtWhen(start, bk.tz, { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })} (${tzLabel(bk.tz)})`;
    // Last check right before saving, so two people can't grab the same time.
    const again = await busyFor(ctx, bk, agent, start - 864e5, start + 864e5);
    if (again.some((x) => start < x.end && start + ap.mins * 60000 > x.start)) return json({ error: 'That time was just taken. Pick another.' }, 409);
    if (ctx.calendar && agent?.email) ap.extEventId = await ctx.calendar.add(agent.email, { title: ap.title, start, end: start + ap.mins * 60000, location: ap.location, notes: `Booked through Groundwork.\n${lead.phones[0] ? 'Phone: ' + lead.phones[0] + '\n' : ''}${notes}`, guest: { email: lead.emails[0], name } }).catch(() => null);
    const n = act(r.id, 'appt', `Booked online: ${type.name}, ${when}`, { by: null, when: ap.start });
    const note = { kind: 'activities', id: n.id, data: n };
    await db.upsert([...r.upserts, { kind: 'appts', id: ap.id, data: ap }, note], 'booking:' + slug);
    if (r.deletes.length) await db.remove(r.deletes);
    let emailed = false;
    if (mail) {
      const cancelUrl = `${base}/b/${slug}/cancel/${ap.id}.${cancelMac(secret, ap.id)}`;
      emailed = !!(await mail.send({
        to: lead.emails[0], subject: `Confirmed: ${type.name} with ${agent?.name || company}`, replyTo: agent?.email,
        ...both({ heading: 'You’re booked', lines: [`${type.name} with ${agent?.name || company}`, when, ...(type.location ? ['Where: ' + type.location] : []), 'Need to cancel? Use the link below. To reschedule, just reply to this email.'], button: 'Cancel appointment', url: cancelUrl, footer: company }),
        attachments: [{ filename: 'appointment.ics', content: Buffer.from(ics({ id: ap.id, start, mins: ap.mins, title: `${type.name} with ${agent?.name || company}`, location: type.location, organizer: agent })).toString('base64') }],
      }).catch(() => false));
      if (agent?.email) await mail.send({ to: agent.email, subject: `New booking: ${ap.title}`, replyTo: lead.emails[0], ...both({ heading: 'New booking from your link', lines: [ap.title, when, `${lead.emails[0]}${lead.phones[0] ? ' · ' + lead.phones[0] : ''}`, ...(notes ? ['Notes: ' + notes] : []), r.created ? 'They’re new — added to your CRM.' : 'They were already in your CRM.'], footer: 'Sent by Groundwork.' }) }).catch(() => {});
    }
    if (hooks) {
      if (r.created) await hooks('lead.created', { contactId: r.id, via: 'booking link' }).catch(() => {});
      await hooks('appointment.booked', { appointmentId: ap.id, contactId: r.id, type: type.name, start: ap.start, mins: ap.mins }).catch(() => {});
    }
    return json({ ok: true, emailed }, 201);
  }
  return json({ error: 'Not found.' }, 404);
}

const both = (c) => ({ html: emailHtml(c), text: emailText(c) });

// Calendar file so the client can add the appointment with one tap.
function ics({ id, start, mins, title, location, organizer }) {
  const f = (t) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const e = (s) => String(s || '').replace(/[\\;,]/g, (c) => '\\' + c).replace(/\n/g, '\\n');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Groundwork//Booking//EN', 'METHOD:PUBLISH', 'BEGIN:VEVENT', `UID:${id}@groundhq.app`, `DTSTAMP:${f(Date.now())}`, `DTSTART:${f(start)}`, `DTEND:${f(start + mins * 60000)}`, `SUMMARY:${e(title)}`, ...(location ? [`LOCATION:${e(location)}`] : []), ...(organizer?.email ? [`ORGANIZER;CN=${e(organizer.name)}:mailto:${organizer.email}`] : []), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
export const _test = { cancelMac, ics };
