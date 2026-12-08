// Transaction files on the phone: progress, key dates, and documents (upload, view, review).
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as Print from 'expo-print';
import * as WebBrowser from 'expo-web-browser';
import { TX_TYPES, DATE_LABELS } from '@shared/txdata.js';
import { dayDiff, shortDate, dateInput } from '@shared/lib.js';
import { api, BASE } from './api';

export const txDocs = (s: any, txId: string) => (s.docs || []).filter((d: any) => d.txId === txId);

export function txProgress(s: any, tx: any) {
  const items = TX_TYPES[tx.type]?.items || [];
  const docs = txDocs(s, tx.id);
  const req = items.filter((i) => i.required);
  const approved = req.filter((i) => docs.some((d: any) => d.item === i.key && d.status === 'approved')).length;
  const waiting = docs.filter((d: any) => d.status === 'submitted').length;
  const fix = docs.filter((d: any) => d.status === 'rejected').length;
  const na = tx.na || [];
  const opt = items.filter((i) => !i.required);
  const optDone = opt.filter((i) => docs.some((d: any) => d.item === i.key && d.status === 'approved') || (na.includes(i.key) && !docs.some((d: any) => d.item === i.key && d.versions.length))).length;
  return { approved, required: req.length, waiting, fix, pct: req.length ? Math.round((approved / req.length) * 100) : 0, complete: approved === req.length && optDone === opt.length };
}

export function nextDate(tx: any) {
  const keys = TX_TYPES[tx.type]?.dates || [];
  return keys.map((k) => ({ k, d: tx.dates?.[k] as string })).filter((x) => x.d && dayDiff(x.d + 'T12:00') >= 0 && x.k !== 'acceptance' && x.k !== 'listed').sort((a, b) => a.d.localeCompare(b.d))[0];
}
export const relDays = (d: string) => { const n = dayDiff(d + 'T12:00'); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n > 0 ? `in ${n} days` : n === -1 ? 'yesterday' : `${-n} days ago`; };
export const ymdDate = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd, 12); };

// Same as the website's saveTxDate: Arizona resale defaults fill in after acceptance.
export function txDatePatch(tx: any, k: string, v: string | null) {
  const keys = TX_TYPES[tx.type]?.dates || [];
  const dates = { ...(tx.dates || {}), [k]: v || undefined };
  const filled: string[] = [];
  if (k === 'acceptance' && v && ['buyer', 'listing'].includes(tx.type)) {
    const plus = (n: number) => { const [y, m, d] = v.split('-').map(Number); return dateInput(new Date(y, m - 1, d + n)); };
    if (keys.includes('inspectionEnd') && !dates.inspectionEnd) { dates.inspectionEnd = plus(10); filled.push('inspection period (+10 days)'); }
    if (keys.includes('lsu') && !dates.lsu) { dates.lsu = plus(10); filled.push('LSU (+10 days)'); }
  }
  const log = `${DATE_LABELS[k]} ${v ? 'set to ' + shortDate(v + 'T12:00') : 'cleared'}`;
  const toast = filled.length ? 'Saved. Also filled ' + filled.join(' and ') + '. Check your contract.' : 'Date saved. Reminder task updated.';
  return { patch: { dates }, log, toast };
}

/* ---- documents ---- */
export type PickedFile = { uri: string; name: string; type: string; size: number };

const TYPES: Record<string, string> = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', heic: 'image/heic', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', txt: 'text/plain' };
const typeOf = (name: string, given?: string | null) => (given && Object.values(TYPES).includes(given) ? given : TYPES[(name.split('.').pop() || '').toLowerCase()] || '');

// Take photos of each page; they become one PDF.
export async function scanPages(): Promise<PickedFile | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) throw new Error('Allow camera access in Settings to scan documents.');
  const pages: string[] = [];
  for (;;) {
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.6, base64: true, exif: false });
    if (r.canceled || !r.assets?.[0]?.base64) break;
    pages.push(r.assets[0].base64);
    const more = await askMore(pages.length);
    if (!more) break;
  }
  if (!pages.length) return null;
  return pagesToPdf(pages);
}
let askMore: (n: number) => Promise<boolean> = async () => false;
export const setAskMore = (f: (n: number) => Promise<boolean>) => { askMore = f; };

export async function pagesToPdf(pagesB64: string[]): Promise<PickedFile> {
  const html = `<html><head><style>@page{margin:0}body{margin:0}img{width:100%;height:100vh;object-fit:contain;display:block;page-break-after:always}</style></head><body>${pagesB64.map((b) => `<img src="data:image/jpeg;base64,${b}"/>`).join('')}</body></html>`;
  const { uri } = await Print.printToFileAsync({ html, width: 612, height: 792 });
  const name = `Scan ${new Date().toLocaleDateString('en-US').replace(/\//g, '-')}.pdf`;
  return { uri, name, type: 'application/pdf', size: Math.round(pagesB64.reduce((t, b) => t + b.length * 0.75, 0)) };
}

export async function pickPhoto(): Promise<PickedFile | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
  const a = r.canceled ? null : r.assets?.[0];
  if (!a) return null;
  const name = a.fileName || 'Photo.jpg';
  return { uri: a.uri, name, type: typeOf(name, a.mimeType) || 'image/jpeg', size: a.fileSize || 0 };
}

export async function pickFile(): Promise<PickedFile | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: Object.values(TYPES), copyToCacheDirectory: true });
  const a = r.canceled ? null : r.assets?.[0];
  if (!a) return null;
  return { uri: a.uri, name: a.name, type: typeOf(a.name, a.mimeType), size: a.size || 0 };
}

// Same three steps as the website: signed upload link, upload, then record it on the checklist.
export async function uploadDoc(f: PickedFile, { txId, item, docId, name }: { txId: string; item?: string; docId?: string; name?: string }) {
  if (!f.type) throw new Error('Upload a PDF, image, Word or Excel file.');
  const size = f.size || 1;
  const u = await api<{ uploadUrl: string; path: string; docId: string }>('/api/docs/upload', { txId, item, docId, fileName: f.name, size, type: f.type });
  const form = new FormData();
  form.append('cacheControl', '3600');
  form.append('', { uri: f.uri, name: f.name, type: f.type } as any);
  const put = await fetch(u.uploadUrl, { method: 'PUT', body: form, headers: { 'x-upsert': 'false' } });
  if (!put.ok) throw new Error('The file couldn’t be uploaded. Check your connection and try again.');
  const { doc } = await api<{ doc: any }>('/api/docs/commit', { txId, docId: u.docId, path: u.path, item, fileName: f.name, size, type: f.type, name });
  return doc;
}

export async function openDoc(doc: any, v = doc.versions.length - 1, cert = false) {
  const { url } = await api<{ url: string }>(`/api/docs/file?docId=${encodeURIComponent(doc.id)}&v=${v}&json=1${cert ? '&cert=1' : ''}`);
  await WebBrowser.openBrowserAsync(url, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET });
}

export const reviewDoc = (docId: string, decision: 'approved' | 'rejected', note: string) => api<{ doc: any }>('/api/docs/review', { docId, decision, note }).then((d) => d.doc);
export const removeVersion = (doc: any) => api<{ doc: any }>('/api/docs/remove', { docId: doc.id, v: doc.versions.length - 1 }).then((d) => d.doc);
export const webTx = (id: string) => BASE + '/#tx-' + id;
