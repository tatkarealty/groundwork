// Transaction types, document checklists and key dates. Shared by the app and the server.
// Checklist names follow common Arizona forms; adjust them in one place here.

const R = (key, name, opts = {}) => ({ key, name, required: opts.optional ? false : true, hint: opts.hint || '' });

export const TX_TYPES = {
  buyer: {
    name: 'Residential Buyer', side: 'res',
    items: [
      R('bba', 'Buyer-Broker Exclusive Employment Agreement'),
      R('agency', 'Real Estate Agency Disclosure and Election'),
      R('contract', 'Residential Resale Real Estate Purchase Contract'),
      R('counters', 'Counter Offers / Addenda', { optional: true }),
      R('emd', 'Earnest Money Receipt'),
      R('spds', 'Seller Property Disclosure Statement (signed by buyer)'),
      R('lead', 'Lead-Based Paint Disclosure', { optional: true, hint: 'Homes built before 1978' }),
      R('binsr', "Buyer's Inspection Notice and Seller's Response (BINSR)"),
      R('inspection', 'Home Inspection Report', { optional: true }),
      R('hoa', 'HOA Addendum / Disclosures', { optional: true }),
      R('wire', 'Wire Fraud Advisory'),
      R('lsu', 'Loan Status Update (LSU)', { optional: true, hint: 'Financed purchases' }),
      R('appraisal', 'Appraisal', { optional: true }),
      R('settlement', 'Closing Disclosure / Settlement Statement'),
      R('cda', 'Commission Disbursement Authorization'),
    ],
    dates: ['acceptance', 'earnest', 'inspectionEnd', 'binsrResponse', 'lsu', 'appraisal', 'walkthrough', 'coe'],
  },
  listing: {
    name: 'Residential Listing', side: 'res',
    items: [
      R('listing', 'Residential Listing Agreement (Exclusive Right to Sell)'),
      R('agency', 'Real Estate Agency Disclosure and Election'),
      R('spds', 'Seller Property Disclosure Statement (SPDS)'),
      R('lead', 'Lead-Based Paint Disclosure', { optional: true, hint: 'Homes built before 1978' }),
      R('clue', 'CLUE Report', { optional: true }),
      R('mls', 'MLS Input Sheet / Listing Photos Release', { optional: true }),
      R('contract', 'Accepted Purchase Contract'),
      R('counters', 'Counter Offers / Addenda', { optional: true }),
      R('binsr', "Buyer's Inspection Notice and Seller's Response (BINSR)"),
      R('hoa', 'HOA Addendum / Disclosures', { optional: true }),
      R('wire', 'Wire Fraud Advisory'),
      R('settlement', 'Settlement Statement'),
      R('cda', 'Commission Disbursement Authorization'),
    ],
    dates: ['listed', 'expiration', 'acceptance', 'inspectionEnd', 'binsrResponse', 'appraisal', 'coe'],
  },
  lease: {
    name: 'Residential Lease', side: 'res',
    items: [
      R('owneragreement', 'Residential Lease Owner Agreement', { optional: true, hint: 'If representing the owner' }),
      R('agency', 'Real Estate Agency Disclosure and Election'),
      R('application', 'Rental Application(s)'),
      R('lease', 'Residential Lease Agreement'),
      R('lead', 'Lead-Based Paint Disclosure', { optional: true, hint: 'Homes built before 1978' }),
      R('movein', 'Move-In Inspection / Condition Report'),
      R('deposit', 'Deposit Receipt'),
      R('cda', 'Commission Disbursement Authorization'),
    ],
    dates: ['acceptance', 'leaseStart', 'leaseEnd'],
  },
  comsale: {
    name: 'Commercial Sale', side: 'com',
    items: [
      R('rep', 'Listing or Buyer Representation Agreement'),
      R('agency', 'Agency Disclosure'),
      R('loi', 'Letter of Intent', { optional: true }),
      R('psa', 'Purchase and Sale Agreement'),
      R('amend', 'Amendments', { optional: true }),
      R('dd', 'Due Diligence Materials', { optional: true }),
      R('title', 'Title Commitment', { optional: true }),
      R('settlement', 'Closing Statement'),
      R('cda', 'Commission Disbursement Authorization'),
    ],
    dates: ['acceptance', 'earnest', 'ddEnd', 'coe'],
  },
  comlease: {
    name: 'Commercial Lease', side: 'com',
    items: [
      R('rep', 'Tenant or Landlord Representation Agreement'),
      R('agency', 'Agency Disclosure'),
      R('loi', 'Letter of Intent'),
      R('lease', 'Executed Lease'),
      R('amend', 'Lease Amendments', { optional: true }),
      R('estoppel', 'Estoppel / SNDA', { optional: true }),
      R('commission', 'Commission Agreement'),
      R('cda', 'Commission Disbursement Authorization'),
    ],
    dates: ['acceptance', 'leaseStart', 'leaseEnd', 'renewalNotice'],
  },
};

export const DATE_LABELS = {
  acceptance: 'Contract acceptance', earnest: 'Earnest money due', inspectionEnd: 'Inspection period ends',
  binsrResponse: 'BINSR response due', lsu: 'Loan Status Update due', appraisal: 'Appraisal deadline',
  walkthrough: 'Final walkthrough', coe: 'Close of escrow', listed: 'Listing date', expiration: 'Listing expires',
  leaseStart: 'Lease start', leaseEnd: 'Lease end', ddEnd: 'Due diligence ends', renewalNotice: 'Renewal notice deadline',
};

export const PARTY_ROLES = ['Escrow officer', 'Lender', "Other side's agent", 'Listing agent', "Buyer's agent", "Other side's broker", "Other side's TC", 'Co-buyer', 'Co-seller', 'Co-tenant', 'Title company', 'Inspector', 'Attorney', 'Transaction coordinator', 'Other'];

export const DOC_STATUS = {
  missing: { label: 'Missing', tone: '' },
  submitted: { label: 'Waiting on review', tone: 'warn' },
  approved: { label: 'Approved', tone: 'good' },
  rejected: { label: 'Needs changes', tone: 'bad' },
};

// Business days between two dates (Mon–Fri; holidays not counted).
export function businessDaysBetween(from, to) {
  const a = new Date(from); a.setHours(0, 0, 0, 0);
  const b = new Date(to); b.setHours(0, 0, 0, 0);
  let n = 0;
  const step = a <= b ? 1 : -1;
  for (const d = new Date(a); step > 0 ? d < b : d > b; d.setDate(d.getDate() + step)) {
    const day = d.getDay();
    if (day !== 0 && day !== 6) n += step;
  }
  return n;
}
export const REVIEW_DAYS = 10;
export const reviewDaysLeft = (submittedAt, now = Date.now()) => REVIEW_DAYS - businessDaysBetween(submittedAt, now);
export const RETENTION_YEARS = 5;

// Opening escrow: which checklist documents must be uploaded first, which are attached by
// default, and who it goes to. Uploaded is enough; escrow usually opens before broker review.
export const ESCROW = {
  buyer: { need: ['contract'], attach: ['contract', 'counters'], client: 'Buyer', ask: 'send the earnest money wiring instructions to the buyer' },
  listing: { need: ['contract'], attach: ['contract', 'counters'], client: 'Seller', ask: 'send the seller their opening package' },
  comsale: { need: ['psa'], attach: ['psa', 'amend'], client: 'Client', ask: 'send the earnest money instructions to the buyer' },
};
export const ESCROW_MAX_BYTES = 15 * 1024 * 1024; // keeps the email under most mail servers' 20–25 MB limit
export const TITLE_ROLES = ['Escrow officer', 'Title company'];
export const LENDER_ROLES = ['Lender'];
// The other side of the deal: copied on the open-escrow email by default, along with your own TC.
export const OTHER_SIDE_ROLES = ["Other side's agent", 'Listing agent', "Buyer's agent", "Other side's broker", "Other side's TC"];
export const ESCROW_CC_ROLES = [...OTHER_SIDE_ROLES, 'Transaction coordinator'];

const first = (n) => String(n || '').trim().split(/\s+/)[0] || '';
const usd = (n) => (n ? '$' + Number(n).toLocaleString('en-US') : '');
const longDate = (d) => (d ? new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '');
const partyLine = (p) => [p.name, p.company, p.phone, p.email].filter(Boolean).join(', ');

// The prefilled "open escrow" email. Everything is editable before it's sent.
export function escrowDraft({ tx, client, docNames = [], me = {} }) {
  const cfg = ESCROW[tx.type] || ESCROW.buyer;
  const parties = tx.parties || [];
  const title = parties.find((p) => TITLE_ROLES.includes(p.role) && p.email);
  const lenders = parties.filter((p) => LENDER_ROLES.includes(p.role) && p.email);
  const others = parties.filter((p) => OTHER_SIDE_ROLES.includes(p.role));
  const otherLabel = (r) => ({ "Other side's agent": 'Other agent', "Other side's broker": 'Other broker', "Other side's TC": 'Other side’s TC' }[r] || r);
  const d = tx.details || {}, dates = tx.dates || {};
  const greet = [title, ...lenders].map((p) => first(p?.name)).filter(Boolean);
  const facts = [
    ['Property', tx.name],
    ['Purchase price', usd(d.price)],
    ['Earnest money', usd(d.earnest)],
    ['Contract acceptance', longDate(dates.acceptance)],
    ['Close of escrow', longDate(dates.coe)],
    ['Financing', d.financing || ''],
    ...(lenders.length ? lenders.map((p) => ['Lender', partyLine(p)]) : d.financing === 'Cash' ? [['Lender', 'None, cash purchase']] : []),
    ...others.map((p) => [otherLabel(p.role), partyLine(p)]),
  ].filter(([, v]) => v);
  const docs = docNames.length ? docNames.join(', ').replace(/, ([^,]*)$/, ' and $1') : 'the contract';
  // No client contact details: title follows up with them directly, and the other side is copied.
  const subject = `Open escrow: ${tx.name}`;
  const body = `Hi ${greet.length ? greet.join(' and ') : 'there'},

Please open escrow for ${tx.name}. Attached: ${docs}.

${facts.map(([k, v]) => `${k}: ${v}`).join('\n')}

When it's open, please reply with the escrow number and ${cfg.ask}.${lenders.length ? ' Lender, please confirm you have everything you need.' : ''}

Thank you,${me.signature ? '' : '\n' + (me.name || '')}`.trim();
  return { subject, body, title, lenders };
}
