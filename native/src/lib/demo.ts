// Sample transaction files, documents and signing requests for "Try with sample data".
// Every person and address here is invented. Nothing is saved.
import { makeSeed } from '@shared/seed.js';
import { dateInput } from '@shared/lib.js';

const day = (n: number) => dateInput(new Date(Date.now() + n * 864e5));
const ts = (n: number) => new Date(Date.now() + n * 864e5).toISOString();
const by = { name: 'Austin Tatka', email: 'austin@tatkarealty.com' };
const jamie = { name: 'Jamie Ortiz', email: 'jamie@example.com' };

function doc(id: string, txId: string, item: string, name: string, status: string, n: number, who = by, note?: string) {
  const versions = [{ fileName: name.replace(/[^\w ]/g, '') + '.pdf', at: ts(n), by: who, size: 240000, path: 'demo/' + id }];
  return { id, txId, item, name, status, versions, submittedAt: ts(n), review: status === 'approved' ? { by, at: ts(n + 1), note: '' } : status === 'rejected' ? { by, at: ts(n + 1), note } : null, history: [] };
}

export function demoState() {
  const s: any = makeSeed();
  s.transactions = [
    { id: 'tx1', name: '3417 E Sweetwater Ave', type: 'buyer', status: 'Open', contactId: 'c2', agentId: 'u1', dealId: 'd2', created: ts(-12),
      dates: { acceptance: day(-9), earnest: day(-6), inspectionEnd: day(1), binsrResponse: day(6), lsu: day(1), appraisal: day(12), walkthrough: day(20), coe: day(22) },
      details: { price: 615000, commissionPct: 2.5, financing: 'Conventional', earnest: 6000 }, na: ['lead'],
      parties: [{ role: 'Escrow officer', name: 'Dana Whitfield', company: 'Desert Sun Title', phone: '4805550142', email: 'dana@example.com' }, { role: 'Lender', name: 'Chris Patel', company: 'Saguaro Home Loans', phone: '6025550188', email: 'chris@example.com' }], log: [] },
    { id: 'tx2', name: '6110 N 19th Pl', type: 'buyer', status: 'Open', contactId: 'c12', agentId: 'u2', dealId: 'd7', created: ts(-20),
      dates: { acceptance: day(-18), earnest: day(-15), inspectionEnd: day(-8), binsrResponse: day(-3), coe: day(9) },
      details: { price: 489000, commissionPct: 2.5, financing: 'FHA' }, na: [], parties: [], log: [] },
    { id: 'tx3', name: '2218 W Wahalla Ln', type: 'listing', status: 'Open', contactId: 'c3', agentId: 'u1', dealId: 'd3', created: ts(-30),
      dates: { listed: day(-25), expiration: day(155) }, details: { price: 735000, commissionPct: 2.5 }, na: ['clue'], parties: [], log: [] },
    { id: 'tx4', name: '1904 E Grovers Ave', type: 'listing', status: 'Closed', contactId: 'c8', agentId: 'u1', dealId: 'd8', created: ts(-80),
      dates: { listed: day(-75), acceptance: day(-50), coe: day(-20) }, details: { price: 552000, commissionPct: 2.5 }, na: [], parties: [], log: [] },
  ];
  s.docs = [
    doc('dc1', 'tx1', 'bba', 'Buyer-Broker Agreement', 'approved', -14),
    doc('dc2', 'tx1', 'agency', 'Agency Disclosure', 'approved', -14),
    doc('dc3', 'tx1', 'contract', 'Purchase Contract', 'approved', -9),
    doc('dc4', 'tx1', 'emd', 'Earnest Money Receipt', 'submitted', -1),
    doc('dc5', 'tx1', 'spds', 'SPDS signed by buyer', 'rejected', -3, by, 'Missing buyer initials on page 4.'),
    doc('dc6', 'tx2', 'bba', 'Buyer-Broker Agreement', 'approved', -22, jamie),
    doc('dc7', 'tx2', 'contract', 'Purchase Contract', 'submitted', -2, jamie),
    doc('dc8', 'tx2', 'binsr', 'BINSR', 'submitted', 0, jamie),
    doc('dc9', 'tx3', 'listing', 'Listing Agreement', 'approved', -26),
    doc('dc10', 'tx3', 'spds', 'SPDS', 'approved', -24),
  ];
  s.envelopes = [
    { id: 'env1a2b3c4d5e6f', name: 'BINSR — 3417 E Sweetwater', status: 'sent', emailed: true, ordered: false, txId: 'tx1', contactId: 'c2', createdBy: by, createdAt: ts(-1), fileName: 'BINSR.pdf', pageCount: 3, fields: [{}, {}, {}],
      signers: [{ id: 's1', name: 'Marcus Delgado', email: 'marcus@example.com', role: 'Buyer', status: 'signed', viewedAt: ts(-0.9), signedAt: ts(-0.8) }, { id: 's2', name: 'Elena Delgado', email: 'elena@example.com', role: 'Co-buyer', status: 'viewed', viewedAt: ts(-0.5) }],
      events: [{ at: ts(-1), text: 'Sent to Marcus Delgado and Elena Delgado' }, { at: ts(-0.9), text: 'Marcus Delgado opened it' }, { at: ts(-0.8), text: 'Marcus Delgado signed' }, { at: ts(-0.5), text: 'Elena Delgado opened it' }] },
    { id: 'env2b3c4d5e6f7a', name: 'Listing Agreement — 8812 W Questa', status: 'sent', emailed: true, ordered: false, contactId: 'c10', createdBy: by, createdAt: ts(-0.2), fileName: 'Listing Agreement.pdf', pageCount: 6, fields: [{}, {}],
      signers: [{ id: 's3', name: 'Austin Tatka', email: 'austin@tatkarealty.com', role: 'Broker', status: 'sent' }, { id: 's4', name: 'Sam Rivera', email: 'sam@example.com', role: 'Seller', status: 'signed', signedAt: ts(-0.1) }],
      events: [{ at: ts(-0.2), text: 'Sent to Austin Tatka and Sam Rivera' }, { at: ts(-0.1), text: 'Sam Rivera signed' }] },
    { id: 'env3c4d5e6f7a8b', name: 'Lead-Based Paint Disclosure', status: 'completed', emailed: true, contactId: 'c3', createdBy: by, createdAt: ts(-6), completedAt: ts(-5), fileName: 'Lead Paint.pdf', pageCount: 1, fields: [{}],
      signers: [{ id: 's5', name: 'Hannah Brooks', email: 'hannah@example.com', role: 'Seller', status: 'signed', signedAt: ts(-5) }], events: [{ at: ts(-6), text: 'Sent to Hannah Brooks' }, { at: ts(-5), text: 'Hannah Brooks signed' }, { at: ts(-5), text: 'Signed copy ready' }] },
  ];
  return s;
}
