import { daysAgo, daysFrom } from './lib.js';

// Sample data so the app opens in a working state. Every name here is invented.
export function makeSeed() {
  const C = (id, first, last, phone, email, source, created, lastContact, tags = [], extra = {}) =>
    ({ id, first, last, phone, email, source, created: daysAgo(created), lastContact: lastContact == null ? null : daysAgo(lastContact), tags, sides: ['res'], owner: 'u1', ...extra });

  const contacts = [
    C('c1', 'Priya', 'Raman', '6025550141', 'priya.raman@example.com', 'Referral', 40, 1, ['Relocating', 'Pre-approved'], { sides: ['res', 'com'], company: 'Desert Ridge Pediatrics', note: 'Also a commercial client — practice is expanding.' }),
    C('c2', 'Marcus', 'Delgado', '4805550188', 'mdelgado@example.com', 'Zillow', 62, 2, ['First-time buyer', 'FHA']),
    C('c3', 'Hannah', 'Brooks', '6235550119', 'hbrooks@example.com', 'AZ Flat List', 35, 3, ['Upgraded to full service']),
    C('c4', 'Tyler', 'Nguyen', '6025550172', 'tnguyen@example.com', 'Website', 28, 12, ['First-time buyer']),
    C('c5', 'Gloria', 'Fuentes', '4805550133', 'gfuentes@example.com', 'Zillow', 0, null, []),
    C('c6', 'Ben', 'Okafor', '6025550160', 'ben.okafor@example.com', 'Open House', 4, 4, ['Has home to sell']),
    C('c7', 'Rachel', 'Kim', '4805550194', 'rkim@example.com', 'Sphere', 120, 46, ['Investor']),
    C('c8', 'Derek', 'Lawson', '6235550107', 'dlawson@example.com', 'Referral', 210, 30, ['Past client', 'Sends referrals']),
    C('c9', 'Samantha', 'Cole', '6025550125', 'scole@example.com', 'Website', 1, null, ['Wants valuation']),
    C('c10', 'Jordan', 'Whitaker', '4805550151', 'jwhitaker@example.com', 'Realtor.com', 9, 9, ['VA loan']),
    C('c11', 'Elena', 'Marsh', '6025550177', 'emarsh@example.com', 'Facebook', 75, 38, []),
    C('c12', 'Chris', 'Patel', '4805550112', 'cpatel@example.com', 'Sign Call', 15, 5, ['Cash buyer']),
  ];

  const D = (id, contactId, kind, stage, price, area, stageDays, gciPct, extra = {}) =>
    ({ id, side: 'res', contactId, kind, stage, price, area, gci: Math.round(price * gciPct), stageSince: daysAgo(stageDays), created: daysAgo(stageDays + 5), ...extra });

  const deals = [
    D('d1', 'c1', 'Buyer', 'Active', 1150000, 'Paradise Valley · 4 bd, pool', 9, 0.025),
    D('d2', 'c2', 'Buyer', 'Under Contract', 615000, '3417 E Sweetwater Ave', 12, 0.025, { closeDate: daysFrom(18) }),
    D('d3', 'c3', 'Seller', 'Active', 489000, '2218 W Wahalla Ln', 21, 0.02),
    D('d4', 'c4', 'Buyer', 'Nurture', 400000, 'North Phoenix · 3 bd', 20, 0.025),
    D('d5', 'c5', 'Buyer', 'Lead', 550000, 'Ahwatukee · 3–4 bd', 0, 0.025),
    D('d6', 'c6', 'Buyer', 'Lead', 475000, 'Glendale · single level', 4, 0.025),
    D('d7', 'c7', 'Buyer', 'Nurture', 700000, 'Tempe · duplex/fourplex', 60, 0.025),
    D('d8', 'c8', 'Seller', 'Closed', 535000, '1904 E Grovers Ave', 92, 0.025, { closeDate: daysAgo(92) }),
    D('d9', 'c9', 'Seller', 'Lead', 620000, 'Moon Valley', 1, 0.025),
    D('d10', 'c10', 'Buyer', 'Active', 520000, 'Peoria · 4 bd', 6, 0.025),
    D('d11', 'c11', 'Seller', 'Nurture', 410000, 'Mesa · 3 bd', 40, 0.025),
    D('d12', 'c12', 'Buyer', 'Under Contract', 780000, '6110 N 19th Pl', 5, 0.025, { closeDate: daysFrom(9) }),
    D('d13', 'c6', 'Seller', 'Nurture', 390000, 'Current home · Glendale', 4, 0.025),
  ];

  const T = (id, title, type, dueDays, contactId, done = false) =>
    ({ id, title, type, due: dueDays < 0 ? daysAgo(-dueDays) : daysFrom(dueDays), contactId, done, owner: 'u1' });
  const tasks = [
    T('t1', 'Call new Zillow lead', 'Call', 0, 'c5'),
    T('t2', 'Remind Marcus: BINSR response due Friday', 'Text', 0, 'c2'),
    T('t3', 'Call Samantha about a valuation', 'Call', 0, 'c9'),
    T('t4', 'Check in — no contact in 6 weeks', 'Call', -3, 'c7'),
    T('t5', 'Send Elena updated comps', 'Email', -1, 'c11'),
    T('t6', 'Second showing tour — 3 homes', 'Showing', 1, 'c1'),
    T('t7', 'Weekly seller update + showing feedback', 'Email', 2, 'c3'),
    T('t8', 'Send listing CMA for current home', 'Email', 3, 'c6'),
    T('t9', 'Confirm appraisal date with lender', 'Paperwork', 2, 'c12'),
    T('t10', 'Closing anniversary call', 'Call', 6, 'c8'),
    T('t11', 'Send new listings in Peoria', 'Email', 4, 'c10'),
  ];

  const A = (contactId, type, body, d) => ({ id: 'a' + Math.random().toString(36).slice(2, 9), contactId, type, body, at: daysAgo(d) });
  const activities = [
    A('c5', 'lead', 'New lead from Zillow — asked about a 4 bd in Ahwatukee listed at $549K.', 0),
    A('c9', 'lead', 'Website form: “What is my home worth?” — Moon Valley, 4 bd / 3 ba.', 1),
    A('c1', 'call', 'Toured 4 homes. Loved the one on Tatum but wants a bigger lot. Second tour Thursday.', 1),
    A('c1', 'note', 'Referred by Dr. Whitfield. Pre-approved to $1.2M. Practice lease also expiring next year.', 40),
    A('c2', 'stage', 'Moved to Under Contract', 12),
    A('c2', 'text', 'Inspection done. Waiting on the BINSR from Marcus.', 2),
    A('c3', 'email', 'Sent showing feedback from the weekend (5 showings, 1 second look).', 3),
    A('c3', 'note', 'Upgraded from the $995 flat-fee plan to full service. Credit add-ons at closing.', 21),
    A('c4', 'call', 'Not ready until lease ends in spring. Saving for down payment.', 12),
    A('c6', 'note', 'Met at the Arrowhead open house. Needs to sell before buying.', 4),
    A('c7', 'email', 'Sent 3 duplex options in Tempe. No reply yet.', 46),
    A('c8', 'stage', 'Moved to Closed', 92),
    A('c8', 'call', 'Asked how the house is going. Mentioned a coworker who is looking.', 30),
    A('c10', 'call', 'Intro call. VA loan, wants to be in by end of year.', 9),
    A('c11', 'text', 'Said she might list in spring.', 38),
    A('c12', 'stage', 'Moved to Under Contract', 5),
  ];

  return {
    version: 1,
    sample: true,
    users: [{ id: 'u1', name: 'Austin Tatka', role: 'Broker / Owner' }],
    contacts, deals, tasks, activities,
  };
}

export function emptyState() {
  return { version: 1, sample: false, users: [{ id: 'u1', name: 'Austin Tatka', role: 'Broker / Owner' }], contacts: [], deals: [], tasks: [], activities: [] };
}
