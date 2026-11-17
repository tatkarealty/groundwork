// Turns an incoming website lead into Groundwork records, using the same rules
// as adding someone by hand: duplicate check, Lead Flow (agent + action plan).
import { reducer, act } from '../../src/store.js';
import { fromRecords, diff } from '../../src/records.js';
import { uid, iso, num } from '../../src/lib.js';

const str = (v, max = 500) => (v == null ? '' : String(v).trim().slice(0, max));
const digits = (v) => str(v, 40).replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
const pick = (o, ...keys) => { for (const k of keys) if (o[k] != null && o[k] !== '') return o[k]; return ''; };

// Accepts flat fields (first_name, email, …) or nested { person: {…}, property: {…} } objects.
export function normalize(body) {
  const p = { ...body, ...(typeof body.person === 'object' && body.person ? body.person : {}) };
  const prop = typeof body.property === 'object' && body.property ? body.property : body;
  let first = str(pick(p, 'firstName', 'first_name', 'first', 'fname'), 80);
  let last = str(pick(p, 'lastName', 'last_name', 'last', 'lname'), 80);
  const name = str(pick(p, 'name', 'fullName', 'full_name'), 160);
  if (!first && !last && name) { const parts = name.split(/\s+/); first = parts.shift(); last = parts.join(' '); }
  const listOf = (v) => (Array.isArray(v) ? v.map((x) => (typeof x === 'object' ? x.value || x.v : x)) : v ? [v] : []);
  const emails = [...listOf(p.emails), ...listOf(pick(p, 'email', 'Email'))].map((e) => str(e, 200).toLowerCase()).filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  const phones = [...listOf(p.phones), ...listOf(pick(p, 'phone', 'Phone', 'mobile', 'cell'))].map(digits).filter((d) => d.length >= 7);
  const tagsRaw = pick(p, 'tags', 'tag');
  const tags = (Array.isArray(tagsRaw) ? tagsRaw : String(tagsRaw || '').split(',')).map((t) => str(t, 40)).filter(Boolean).slice(0, 10);
  const address = [str(pick(prop, 'street', 'address', 'propertyAddress', 'property_address'), 200), str(pick(prop, 'city'), 80), [str(pick(prop, 'state'), 20), str(pick(prop, 'zip', 'zipcode', 'postal', 'code'), 12)].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const sideRaw = str(pick(body, 'side', 'division'), 20).toLowerCase();
  return {
    first, last, emails: [...new Set(emails)], phones: [...new Set(phones)], tags,
    source: str(pick(body, 'source', 'lead_source', 'leadSource'), 60),
    type: str(pick(body, 'type', 'inquiry', 'form'), 60),
    message: [str(pick(body, 'message', 'notes', 'comments'), 3000), str(body.description, 1000), str(prop.url || body.pageUrl, 300) && 'Link: ' + str(prop.url || body.pageUrl, 300)].filter(Boolean).join('\n'),
    address,
    price: num(pick(prop, 'price', 'listPrice', 'value', 'budget')),
    side: sideRaw.startsWith('com') ? 'com' : sideRaw.startsWith('res') ? 'res' : '',
  };
}

export function applyLead(rows, lead, key) {
  const before = fromRecords(rows);
  let s = { ...before, me: before.users[0]?.id || 'u1', sample: false };
  if (!lead.first && !lead.last && !lead.emails.length && !lead.phones.length) return { error: 'Send at least a name, email or phone.' };
  if (!lead.emails.length && !lead.phones.length) return { error: 'Send an email or phone so you can follow up.' };

  const source = lead.source || key.source || 'Website';
  const side = lead.side || key.side || 'res';
  const describe = [lead.type || 'Inquiry', 'from ' + (key.name || source)].join(' ') + (lead.message ? ': ' + lead.message : '.') + (lead.address ? '\nProperty: ' + lead.address : '') + (lead.price ? '\nPrice: $' + lead.price.toLocaleString('en-US') : '');

  const match = s.contacts.find((c) =>
    (lead.emails.length && (c.emails || []).some((e) => lead.emails.includes(String(e.v).toLowerCase()))) ||
    (lead.phones.length && (c.phones || []).some((p) => lead.phones.includes(digits(p.v)))));

  if (match) {
    // Repeat inquiry: log it, fill in anything new, and put a follow-up on the agent's list.
    const patch = {
      phones: [...(match.phones || []), ...lead.phones.filter((d) => !(match.phones || []).some((p) => digits(p.v) === d)).map((v) => ({ v, label: 'Mobile' }))],
      emails: [...(match.emails || []), ...lead.emails.filter((e) => !(match.emails || []).some((x) => String(x.v).toLowerCase() === e)).map((v) => ({ v, label: 'Personal' }))],
      tags: [...new Set([...(match.tags || []), ...lead.tags])],
      sides: [...new Set([...(match.sides || ['res']), side])],
      ...(match.first || !lead.first ? {} : { first: lead.first }),
      ...(match.last || !lead.last ? {} : { last: lead.last }),
      ...(match.address || !lead.address ? {} : { address: lead.address }),
    };
    s = reducer(s, { type: 'contact/update', id: match.id, patch });
    s = reducer(s, { type: 'activity/add', activity: act(match.id, 'lead', 'Repeat ' + describe.charAt(0).toLowerCase() + describe.slice(1), { by: null }) });
    s = reducer(s, { type: 'task/save', task: { id: uid('t'), title: 'Follow up — new inquiry from ' + (key.name || source), type: 'Call', due: iso(Date.now()), contactId: match.id, done: false, agentId: match.agentId } });
    return { id: match.id, created: false, ...diff(before, s) };
  }

  const contact = {
    id: uid('c'), first: lead.first, last: lead.last, stage: 'Lead', source,
    phones: lead.phones.map((v, i) => ({ v, label: i ? 'Other' : 'Mobile' })), emails: lead.emails.map((v, i) => ({ v, label: i ? 'Other' : 'Personal' })),
    address: lead.address, lender: '', timeframe: '', priceMin: null, priceMax: null, tags: lead.tags, background: '', details: {}, sides: [side],
    created: iso(Date.now()), lastComm: null, runs: [], unread: false,
    // A lead page or booking link sends its leads to that agent (else Lead Flow decides).
    ...(key.agentId && s.users.some((u) => u.id === key.agentId) ? { agentId: key.agentId } : {}),
  };
  s = reducer(s, { type: 'contact/add', contact, note: describe, noteType: 'lead', noteBy: null, ...(key.planId && s.plans.some((p) => p.id === key.planId) ? { planId: key.planId } : {}) });
  return { id: contact.id, created: true, ...diff(before, s) };
}
