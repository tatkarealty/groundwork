// Builds the finished signed PDF (every field stamped onto the original pages, with an envelope
// ID footer on each page) and, as its own file, the Certificate of Completion.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const AZ = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Phoenix', dateStyle: 'medium', timeStyle: 'medium' });
export const azTime = (iso) => (iso ? AZ.format(new Date(iso)) + ' MST (Arizona)' : '—');
export const azDate = (iso) => new Intl.DateTimeFormat('en-US', { timeZone: 'America/Phoenix', month: '2-digit', day: '2-digit', year: 'numeric' }).format(new Date(iso));

// The standard PDF font only covers Windows-1252; swap anything else for '?'.
const WIN = /[^\x20-\x7E\xA0-\xFF‘’“”–—•…€]/g;
export const win = (s) => String(s ?? '').replace(/[\r\n\t]+/g, ' ').replace(WIN, '?');

function wrap(text, font, size, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of win(para).split(' ')) {
      const t = line ? line + ' ' + word : word;
      if (font.widthOfTextAtSize(t, size) <= maxW) { line = t; continue; }
      if (line) out.push(line);
      // Break very long words (hashes, user agents).
      let w = word;
      while (font.widthOfTextAtSize(w, size) > maxW) {
        let i = w.length; while (i > 1 && font.widthOfTextAtSize(w.slice(0, i), size) > maxW) i--;
        out.push(w.slice(0, i)); w = w.slice(i);
      }
      line = w;
    }
    out.push(line);
  }
  return out;
}

export async function stampPdf({ bytes, env, images, completedAt, events }) {
  const pdf = await PDFDocument.load(bytes);
  // Lock any fillable form fields so their values become part of the page.
  try { const form = pdf.getForm(); if (form.getFields().length) form.flatten(); } catch { /* keep going */ }
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.06, 0.12, 0.33);
  const gray = rgb(0.45, 0.45, 0.45);
  const pages = pdf.getPages();
  const emb = {};
  for (const [k, b] of Object.entries(images)) emb[k] = await pdf.embedPng(b);

  for (const f of env.fields) {
    const page = pages[f.page];
    if (!page) continue;
    const box = page.getCropBox();
    const w = f.w * box.width, h = f.h * box.height;
    const x = box.x + f.x * box.width, y = box.y + box.height - (f.y + f.h) * box.height;
    const value = env.values?.[f.id];
    if (f.type === 'signature' || f.type === 'initials') {
      const img = emb[f.signerId + ':' + f.type];
      if (!img) continue;
      const k = Math.min(w / img.width, h / img.height);
      page.drawImage(img, { x: x + (w - img.width * k) / 2, y: y + (h - img.height * k) / 2, width: img.width * k, height: img.height * k });
    } else if (f.type === 'checkbox') {
      if (value === true) {
        const t = Math.max(1, Math.min(w, h) * 0.12);
        page.drawLine({ start: { x: x + w * 0.18, y: y + h * 0.5 }, end: { x: x + w * 0.42, y: y + h * 0.2 }, thickness: t, color: ink });
        page.drawLine({ start: { x: x + w * 0.42, y: y + h * 0.2 }, end: { x: x + w * 0.85, y: y + h * 0.85 }, thickness: t, color: ink });
      }
    } else if (value) {
      const text = win(value);
      let size = Math.max(6, Math.min(12, h * 0.72));
      while (size > 5 && font.widthOfTextAtSize(text, size) > w - 2) size -= 0.5;
      page.drawText(text, { x: x + 1, y: y + (h - size * 0.72) / 2, size, font, color: ink });
    }
  }

  // Envelope ID on every original page, like the big e-sign services.
  for (const page of pages) {
    const box = page.getCropBox();
    page.drawText(`Groundwork e-sign · Envelope ID: ${env.id}`, { x: box.x + 14, y: box.y + 5, size: 6, font, color: gray });
  }

  pdf.setTitle(win(env.name));
  pdf.setSubject(`Electronically signed · Envelope ${env.id}`);
  pdf.setProducer('Groundwork e-sign');
  pdf.setCreator('Groundwork');
  pdf.setModificationDate(new Date(completedAt));
  return pdf.save({ useObjectStreams: false });
}

// The Certificate of Completion as a separate PDF. `files` are the signed files it covers,
// with their SHA-256 fingerprints, so the certificate and the signed copy stay tied together.
export async function certificatePdf({ env, images, completedAt, events, pageCount, files = [] }) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const gray = rgb(0.45, 0.45, 0.45);
  const emb = {};
  for (const [k, b] of Object.entries(images)) emb[k] = await pdf.embedPng(b);
  let page, y;
  const M = 50, W = 612 - M * 2;
  const newPage = () => { page = pdf.addPage([612, 792]); y = 792 - M; };
  const need = (h) => { if (y - h < M) newPage(); };
  const text = (t, { size = 9, f = font, color = rgb(0.1, 0.1, 0.1), indent = 0, gap = 3 } = {}) => {
    for (const line of wrap(t, f, size, W - indent)) { need(size + gap); page.drawText(line, { x: M + indent, y: y - size, size, font: f, color }); y -= size + gap; }
  };
  const kv = (k, v) => {
    const lines = wrap(v, font, 9, W - 150);
    need(lines.length * 12);
    page.drawText(win(k), { x: M, y: y - 9, size: 9, font: bold, color: rgb(0.3, 0.3, 0.3) });
    lines.forEach((l, i) => page.drawText(l, { x: M + 150, y: y - 9 - i * 12, size: 9, font }));
    y -= lines.length * 12 + 2;
  };
  const rule = () => { need(14); y -= 6; page.drawLine({ start: { x: M, y }, end: { x: M + W, y }, thickness: 0.5, color: rgb(0.8, 0.8, 0.8) }); y -= 8; };

  newPage();
  page.drawRectangle({ x: M, y: y - 4, width: 34, height: 5, color: rgb(0, 0.6, 0.843) });
  y -= 14;
  text('Certificate of Completion', { size: 18, f: bold, gap: 8 });
  kv('Document', env.name);
  kv('Envelope ID', env.id);
  kv('Status', 'Completed');
  kv('Sent by', `${env.createdBy.name || ''} (${env.createdBy.email})`);
  kv('Sent', azTime(env.createdAt));
  kv('Completed', azTime(completedAt));
  kv('Pages signed', String(pageCount));
  kv('Original file SHA-256', env.originalHash);
  for (const f of files) kv(files.length > 1 ? `Signed file SHA-256 (${f.name})` : 'Signed file SHA-256', f.sha256);
  rule();
  text('Signers', { size: 12, f: bold, gap: 6 });
  for (const s of env.signers) {
    need(120);
    text(`${s.name}${s.role ? ' — ' + s.role : ''}`, { size: 10, f: bold });
    kv('Email', s.email);
    const sig = emb[s.id + ':signature'] || emb[s.id + ':initials'];
    if (sig) {
      const k = Math.min(140 / sig.width, 34 / sig.height);
      need(40);
      page.drawText('Signature', { x: M, y: y - 9, size: 9, font: bold, color: rgb(0.3, 0.3, 0.3) });
      page.drawRectangle({ x: M + 148, y: y - 38, width: 150, height: 38, borderColor: rgb(0.85, 0.85, 0.85), borderWidth: 0.5 });
      page.drawImage(sig, { x: M + 153, y: y - 36, width: sig.width * k, height: sig.height * k });
      y -= 44;
    }
    kv('Identity check', s.verifiedAt ? (s.verifiedBy === 'email' ? `Opened from the signing link emailed to the address above, ${azTime(s.verifiedAt)}${s.verifyIp ? ' from IP ' + s.verifyIp : ''}` : `Signing link + one-time code emailed to the address above; code confirmed ${azTime(s.verifiedAt)}${s.verifyIp ? ' from IP ' + s.verifyIp : ''}`) : 'Unique signing link sent to the email above');
    kv('Opened', azTime(s.viewedAt));
    kv('Agreed to e-sign', azTime(s.consentAt));
    kv('Signed', azTime(s.signedAt));
    kv('IP address', s.ip || '—');
    kv('Device', s.ua || '—');
    y -= 6;
  }
  rule();
  text('Event history', { size: 12, f: bold, gap: 6 });
  for (const e of events) text(`${azTime(e.at)} — ${e.text}${e.ip ? ` (IP ${e.ip})` : ''}`, { size: 8 });
  rule();
  text('Each signer agreed to use electronic records and signatures before signing, as provided by the federal ESIGN Act (15 U.S.C. § 7001 et seq.) and the Arizona Electronic Transactions Act (A.R.S. § 44-7001 et seq.). This certificate goes with the signed file listed above. Groundwork keeps the SHA-256 fingerprint of the original file and of each signed file; if a signed file is changed in any way, its fingerprint will no longer match the one on this certificate or the record in Groundwork.', { size: 8, color: gray });

  pdf.setTitle(win(`Certificate of Completion: ${env.name}`));
  pdf.setSubject(`Certificate of Completion · Envelope ${env.id}`);
  pdf.setProducer('Groundwork e-sign');
  pdf.setCreator('Groundwork');
  pdf.setCreationDate(new Date(completedAt));
  pdf.setModificationDate(new Date(completedAt));
  return pdf.save({ useObjectStreams: false });
}
