import { daysAgo, daysFrom, at, DAY, iso } from './lib.js';
import { migrateState } from './records.js';

// Sample data so the app opens in a working state. Every person here is invented.
const USERS = [
  { id: 'u1', name: 'Austin Tatka', role: 'Broker / Owner', email: 'austin@tatkarealty.com' },
  { id: 'u2', name: 'Jamie Ortiz', role: 'Agent (sample)', email: 'jamie@example.com' },
];

const PLANS = [
  { id: 'p1', name: 'New Buyer Lead — 14 days', pauseOnReply: true, steps: [
    { day: 0, type: 'Text', title: 'Intro text', body: 'Hi {first_name}, this is {agent_first} with Tatka Realty. Saw you were looking at homes. Are you hoping to buy in the next few months, or just starting to look?' },
    { day: 0, type: 'Call', title: 'Speed-to-lead call', body: '' },
    { day: 1, type: 'Email', title: 'Email: homes that match', body: 'Hi {first_name},\n\nI pulled a few homes that match what you were looking at. Want me to set up a search so new listings come straight to you?\n\n{agent_name}' },
    { day: 3, type: 'Call', title: 'Follow-up call #2', body: '' },
    { day: 7, type: 'Text', title: 'Check-in text', body: 'Hi {first_name}, any homes catch your eye this week? Happy to set up showings.' },
    { day: 14, type: 'Email', title: 'Email: lender intro', body: 'Hi {first_name},\n\nIf you have not talked to a lender yet, I can connect you with one I trust. Getting pre-approved makes your offer much stronger.\n\n{agent_name}' },
  ] },
  { id: 'p2', name: 'Seller Lead — Home Value', pauseOnReply: true, steps: [
    { day: 0, type: 'Text', title: 'Intro text', body: 'Hi {first_name}, {agent_first} with Tatka Realty. I can put together a value for your home. Is this week good for a quick walk-through?' },
    { day: 0, type: 'Call', title: 'Call to set listing appointment', body: '' },
    { day: 2, type: 'Email', title: 'Email: recent sales nearby', body: 'Hi {first_name},\n\nHere are a few recent sales near you to give a sense of value. I can narrow it down after seeing the house.\n\n{agent_name}' },
    { day: 5, type: 'Call', title: 'Follow-up call', body: '' },
  ] },
  { id: 'p3', name: 'Long-Term Nurture — Monthly', pauseOnReply: false, steps: [
    { day: 30, type: 'Email', title: 'Monthly market update', body: 'Hi {first_name}, quick update on the market in your area this month…' },
    { day: 60, type: 'Text', title: 'Check-in text', body: 'Hi {first_name}, still thinking about a move this year?' },
    { day: 90, type: 'Call', title: 'Quarterly check-in call', body: '' },
  ] },
  { id: 'p4', name: 'Past Client — Stay in Touch', pauseOnReply: false, steps: [
    { day: 0, type: 'Call', title: 'Thank-you call after closing', body: '' },
    { day: 90, type: 'Text', title: '90-day check-in', body: 'Hi {first_name}! How is the new place treating you?' },
    { day: 365, type: 'Call', title: 'Home anniversary call', body: '' },
  ] },
];

const TEMPLATES = [
  { id: 'tp1', kind: 'Text', name: 'Missed you', body: 'Hi {first_name}, sorry I missed you. When is a good time to talk today?' },
  { id: 'tp2', kind: 'Text', name: 'Showing confirm', body: 'Hi {first_name}, confirming our showings tomorrow. I will send the addresses tonight.' },
  { id: 'tp3', kind: 'Email', name: 'Lender referral', subject: 'Lender intro', body: 'Hi {first_name},\n\nHere is the lender I mentioned. They are quick and easy to work with.\n\n{agent_name}' },
  { id: 'tp4', kind: 'Email', name: 'Weekly seller update', subject: 'Your weekly listing update', body: 'Hi {first_name},\n\nHere is how this week went: showings, feedback, and what we should do next.\n\n{agent_name}' },
];

const LEADFLOW = [
  { source: 'Zillow', agentId: 'u1', planId: 'p1' },
  { source: 'Realtor.com', agentId: 'u2', planId: 'p1' },
  { source: 'Website', agentId: 'u1', planId: 'p1' },
  { source: 'AZ Flat List', agentId: 'u1', planId: 'p2' },
  { source: 'Facebook', agentId: 'u2', planId: 'p1' },
];

export function makeSeed() {
  const C = (id, first, last, stage, phone, email, source, created, lastComm, x = {}) => ({
    id, first, last, stage, phones: [{ v: phone, label: 'Mobile' }], emails: email ? [{ v: email, label: 'Personal' }] : [],
    address: '', source, agentId: 'u1', lender: '', timeframe: '', priceMin: null, priceMax: null, tags: [], background: '',
    created: daysAgo(created), lastComm: lastComm == null ? null : daysAgo(lastComm), sides: ['res'], runs: [], unread: false, ...x,
  });
  const contacts = [
    C('c1', 'Priya', 'Raman', 'Active Client', '6025550141', 'priya.raman@example.com', 'Referral', 40, 1, { sides: ['res', 'com'], priceMax: 1200000, timeframe: '0–3 months', tags: ['Relocating', 'Pre-approved', 'Important'], lender: 'Scottsdale Mortgage Advisors', background: 'Physician, owns Desert Ridge Pediatrics (commercial client too). Moving from Chandler. Wants a big lot and a pool.' }),
    C('c2', 'Marcus', 'Delgado', 'Pending', '4805550188', 'mdelgado@example.com', 'Zillow', 62, 0, { priceMin: 550000, priceMax: 625000, tags: ['First-time buyer', 'FHA'], address: '3417 E Sweetwater Ave, Phoenix, AZ' }),
    C('c3', 'Hannah', 'Brooks', 'Active Client', '6235550119', 'hbrooks@example.com', 'AZ Flat List', 35, 3, { tags: ['Upgraded to full service'], address: '2218 W Wahalla Ln, Phoenix, AZ', background: 'Started on the $995 flat-fee plan, upgraded to full service. Credit add-ons at closing.' }),
    C('c4', 'Tyler', 'Nguyen', 'Nurture', '6025550172', 'tnguyen@example.com', 'Website', 28, 12, { priceMin: 375000, priceMax: 420000, timeframe: '6–12 months', tags: ['First-time buyer'], runs: [{ id: 'r4', planId: 'p3', started: daysAgo(12), status: 'running' }] }),
    C('c5', 'Gloria', 'Fuentes', 'Lead', '4805550133', 'gfuentes@example.com', 'Zillow', 0, null, { priceMax: 550000, runs: [{ id: 'r5', planId: 'p1', started: iso(Date.now() - 3 * 36e5), status: 'running' }] }),
    C('c6', 'Ben', 'Okafor', 'Hot Prospect', '6025550160', 'ben.okafor@example.com', 'Open House', 4, 1, { priceMax: 480000, timeframe: '0–3 months', tags: ['Has home to sell'], unread: true }),
    C('c7', 'Rachel', 'Kim', 'Nurture', '4805550194', 'rkim@example.com', 'Sphere', 120, 46, { tags: ['Investor'], priceMax: 700000 }),
    C('c8', 'Derek', 'Lawson', 'Past Client', '6235550107', 'dlawson@example.com', 'Referral', 210, 30, { tags: ['Sends referrals'], address: '1904 E Grovers Ave, Phoenix, AZ', runs: [{ id: 'r8', planId: 'p4', started: daysAgo(92), status: 'running' }] }),
    C('c9', 'Samantha', 'Cole', 'Lead', '6025550125', 'scole@example.com', 'AZ Flat List', 1, null, { tags: ['Wants valuation'], address: 'Moon Valley, Phoenix, AZ', runs: [{ id: 'r9', planId: 'p2', started: daysAgo(1), status: 'running' }] }),
    C('c10', 'Jordan', 'Whitaker', 'Active Client', '4805550151', 'jwhitaker@example.com', 'Realtor.com', 9, 2, { agentId: 'u2', priceMax: 525000, tags: ['VA loan'], unread: true }),
    C('c11', 'Elena', 'Marsh', 'Prospect', '6025550177', 'emarsh@example.com', 'Facebook', 75, 38, { agentId: 'u2', timeframe: '3–6 months' }),
    C('c12', 'Chris', 'Patel', 'Pending', '4805550112', 'cpatel@example.com', 'Sign Call', 15, 1, { tags: ['Cash buyer'], priceMax: 800000 }),
    C('c13', 'Nicole', 'Ferraro', 'Sphere', '6025550199', 'nferraro@example.com', 'Sphere', 400, 70, { tags: ['Gym friend'] }),
    C('c14', 'Omar', 'Haddad', 'Prospect', '4805550145', 'ohaddad@example.com', 'Zillow', 6, 5, { priceMax: 650000, timeframe: '3–6 months' }),
    C('c15', 'Kate', 'Sullivan', 'Lead', '6235550166', '', 'Realtor.com', 0, null, { agentId: 'u2' }),
    C('c16', 'Lucas', 'Brandt', 'Trash', '6025550100', 'lb@example.com', 'Facebook', 50, 44, { background: 'Bad number. Not a real lead.' }),
  ];

  const D = (id, pipeline, stage, contactId, name, price, pct, stageDays, x = {}) =>
    ({ id, pipeline, stage, contactId, name, price, commissionPct: pct, agentId: 'u1', stageSince: daysAgo(stageDays), created: daysAgo(stageDays + 6), closeDate: null, ...x });
  const deals = [
    D('d1', 'buyers', 'Showing', 'c1', 'Raman — Paradise Valley search', 1150000, 2.5, 9),
    D('d2', 'buyers', 'Under Contract', 'c2', '3417 E Sweetwater Ave', 615000, 2.5, 12, { closeDate: daysFrom(18) }),
    D('d3', 'sellers', 'Active Listing', 'c3', '2218 W Wahalla Ln', 489000, 2, 21),
    D('d4', 'buyers', 'Buyer Consult', 'c6', 'Okafor — Glendale buy', 475000, 2.5, 2),
    D('d5', 'sellers', 'Listing Appointment', 'c6', 'Okafor — current home', 390000, 2.5, 2),
    D('d6', 'buyers', 'Offer Submitted', 'c10', '8812 W Questa Dr', 515000, 2.5, 1, { agentId: 'u2' }),
    D('d7', 'buyers', 'Under Contract', 'c12', '6110 N 19th Pl', 780000, 2.5, 5, { closeDate: daysFrom(9) }),
    D('d8', 'sellers', 'Closed', 'c8', '1904 E Grovers Ave', 535000, 2.5, 92, { closeDate: daysAgo(92) }),
    D('d9', 'sellers', 'Pre-Listing', 'c9', 'Cole — Moon Valley', 620000, 2.5, 1),
    D('d10', 'buyers', 'Closed', 'c13', '4021 E Mountain View Rd', 455000, 2.5, 200, { closeDate: daysAgo(200) }),
  ];

  const T = (id, title, type, dueIso, contactId, x = {}) => ({ id, title, type, due: dueIso, contactId, done: false, agentId: 'u1', ...x });
  const tasks = [
    T('t1', 'Speed-to-lead call', 'Call', at(0, 9), 'c5', { runId: 'r5' }),
    T('t1b', 'Intro text', 'Text', at(0, 9), 'c5', { runId: 'r5', body: 'Hi Gloria, this is Austin with Tatka Realty. Saw you were looking at homes. Are you hoping to buy in the next few months, or just starting to look?' }),
    T('t2', 'Remind Marcus: BINSR response due Friday', 'Text', at(0, 11), 'c2'),
    T('t3', 'Call to set listing appointment', 'Call', at(0, 10), 'c9', { runId: 'r9' }),
    T('t4', 'Check in — no contact in 6 weeks', 'Call', at(-3, 10), 'c7'),
    T('t5', 'Send Elena updated comps', 'Email', at(-1, 14), 'c11', { agentId: 'u2' }),
    T('t6', 'Send addresses for tomorrow\'s tour', 'Text', at(0, 17), 'c1'),
    T('t7', 'Weekly seller update + showing feedback', 'Email', at(2, 9), 'c3'),
    T('t8', 'Prep CMA for current home', 'Paperwork', at(1, 9), 'c6'),
    T('t9', 'Confirm appraisal date with lender', 'Paperwork', at(2, 9), 'c12'),
    T('t10', 'Email: recent sales nearby', 'Email', at(1, 9), 'c9', { runId: 'r9', body: 'Hi Samantha,\n\nHere are a few recent sales near you to give a sense of value. I can narrow it down after seeing the house.\n\nAustin Tatka' }),
    T('t11', 'Send new listings in Peoria', 'Email', at(4, 9), 'c10', { agentId: 'u2' }),
    T('t12', 'Follow-up call', 'Call', at(2, 10), 'c14'),
    T('t13', 'Monthly market update', 'Email', at(18, 9), 'c4', { runId: 'r4', body: 'Hi Tyler, quick update on the market in your area this month…' }),
  ];

  const P = (id, title, type, start, mins, contactId, location, x = {}) => ({ id, title, type, start, mins, contactId, location, agentId: 'u1', ...x });
  const appts = [
    P('ap1', 'Second showing tour — 3 homes', 'Showing', at(1, 15), 120, 'c1', 'Paradise Valley'),
    P('ap2', 'Listing appointment', 'Listing Appointment', at(2, 17, 30), 60, 'c6', 'Okafor home, Glendale'),
    P('ap3', 'Buyer consult', 'Buyer Consult', at(0, 16), 45, 'c14', 'Zoom'),
    P('ap4', 'Final walkthrough', 'Showing', at(8, 10), 45, 'c12', '6110 N 19th Pl'),
    P('ap5', 'Closing — Delgado', 'Closing', at(18, 13), 60, 'c2', 'Great American Title'),
    P('ap6', 'Showing — 8812 W Questa', 'Showing', at(-1, 11), 60, 'c10', 'Peoria', { agentId: 'u2' }),
  ];

  const A = (contactId, type, body, when, x = {}) => ({ id: 'a' + Math.random().toString(36).slice(2, 9), contactId, type, body, at: typeof when === 'number' ? daysAgo(when) : when, by: 'u1', ...x });
  const h = (n) => iso(Date.now() - n * 36e5);
  const activities = [
    A('c5', 'lead', 'New lead from Zillow — inquired about 4 bd in Ahwatukee, listed $549K.', h(3), { by: null }),
    A('c5', 'plan', 'Action plan started: New Buyer Lead — 14 days', h(3), { by: null }),
    A('c15', 'lead', 'New lead from Realtor.com — 3 bd in Surprise. No email given.', h(1), { by: null }),
    A('c9', 'lead', 'AZ Flat List: “What is my home worth?” — Moon Valley, 4 bd / 3 ba.', 1, { by: null }),
    A('c1', 'call', 'Toured 4 homes. Loved the one on Tatum but wants a bigger lot. Second tour Thursday.', 1, { outcome: 'Talked', dir: 'out' }),
    A('c1', 'note', 'Referred by Dr. Whitfield. Pre-approved to $1.2M. Practice lease also expiring next year.', 40),
    A('c2', 'stage', 'Stage changed: Active Client → Pending', 12),
    A('c2', 'text', 'Inspection done! Sending the BINSR over tonight.', h(5), { dir: 'in' }),
    A('c2', 'text', 'Great, I will review as soon as it comes in. Response is due Friday.', h(4), { dir: 'out' }),
    A('c3', 'email', 'Weekend recap: 5 showings, 1 second look. Feedback attached.', 3, { dir: 'out', subject: 'Your weekly listing update' }),
    A('c3', 'note', 'Upgraded from the $995 flat-fee plan to full service.', 21),
    A('c4', 'call', 'Not ready until lease ends in spring. Saving for down payment.', 12, { outcome: 'Talked', dir: 'out' }),
    A('c6', 'note', 'Met at the Arrowhead open house. Needs to sell before buying.', 4),
    A('c6', 'text', 'Hey Austin, can we move the listing appointment to Thursday instead?', h(2), { dir: 'in' }),
    A('c7', 'email', 'Sent 3 duplex options in Tempe.', 46, { dir: 'out', subject: 'Duplexes in Tempe' }),
    A('c8', 'stage', 'Stage changed: Closed → Past Client', 60),
    A('c8', 'call', 'Asked how the house is going. Mentioned a coworker who is looking.', 30, { outcome: 'Talked', dir: 'out' }),
    A('c10', 'call', 'Intro call. VA loan, wants to be in by end of year.', 9, { outcome: 'Talked', dir: 'out', by: 'u2' }),
    A('c10', 'text', 'Just saw the offer went in — fingers crossed! Any word from the seller?', h(1), { dir: 'in' }),
    A('c11', 'text', 'Said she might list in spring.', 38, { dir: 'in' }),
    A('c12', 'stage', 'Stage changed: Active Client → Pending', 5),
    A('c12', 'call', 'Appraisal ordered. Should hear back early next week.', 1, { outcome: 'Talked', dir: 'out' }),
    A('c14', 'call', 'Left voicemail.', 5, { outcome: 'Left Message', dir: 'out' }),
    A('c13', 'note', 'Bought with us last spring. Great referral source.', 70),
    A('c16', 'call', 'Number disconnected.', 44, { outcome: 'Bad Number', dir: 'out' }),
  ];

  return migrateState({
    version: 2, sample: true, me: 'u1',
    users: USERS, contacts, deals, tasks, appts, activities,
    plans: PLANS, templates: TEMPLATES, leadFlow: LEADFLOW, lists: [], transactions: [], docs: [], envelopes: [], optouts: [], outbox: [], blasts: [], emailstats: [], emailoptouts: [],
    leadpages: [{ id: 'lp1', slug: 'austin', agentId: 'u1', side: 'res', active: true, title: 'Work with Austin', intro: 'Buying, selling or just curious what your home is worth? Send a quick note and I’ll get back to you today.', links: [{ label: 'Search Phoenix homes', url: 'https://www.zillow.com/phoenix-az/' }], form: { phone: 'required', message: 'optional', questions: [{ id: 'q1', label: 'I’m interested in', options: ['Buying', 'Selling', 'Both', 'Just looking'] }], button: 'Send', thanks: 'Thanks! I’ll reach out shortly.' }, source: 'Instagram', tags: ['IG bio'], planId: '', showBooking: true, accent: 'blue', submissions: 7, lastAt: daysAgo(1), created: daysAgo(40) }],
    bookings: [{ id: 'bk-u1', agentId: 'u1', slug: 'austin', active: true, side: 'res', title: 'Book a time with Austin', intro: 'Pick a time that works for you. You’ll get a confirmation email with the details.', tz: 'America/Phoenix', types: [{ id: 'consult', name: 'Buyer or seller consultation', mins: 30, location: 'Phone call' }, { id: 'tour', name: 'Home tour', mins: 60, location: 'We’ll confirm the address' }], hours: { 0: [], 1: [['09:00', '17:00']], 2: [['09:00', '17:00']], 3: [['09:00', '17:00']], 4: [['09:00', '17:00']], 5: [['09:00', '17:00']], 6: [['10:00', '14:00']] }, buffer: 15, notice: 4, days: 21, step: 30, source: 'Booking link', planId: '', accent: 'blue' }],
  });
}

export function emptyState() {
  return { version: 2, sample: false, me: 'u1', users: [USERS[0]], contacts: [], deals: [], tasks: [], appts: [], activities: [], plans: PLANS, templates: TEMPLATES, leadFlow: LEADFLOW.map((r) => ({ ...r, agentId: 'u1' })), lists: [], transactions: [], docs: [], envelopes: [], optouts: [], outbox: [], blasts: [], emailstats: [], emailoptouts: [], leadpages: [], bookings: [], reviewreqs: [] };
}
