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

export const PARTY_ROLES = ['Escrow officer', 'Lender', "Other side's agent", 'Listing agent', "Buyer's agent", 'Co-buyer', 'Co-seller', 'Co-tenant', 'Title company', 'Inspector', 'Attorney', 'Transaction coordinator', 'Other'];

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
