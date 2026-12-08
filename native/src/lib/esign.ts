// Signing requests on the phone: where each one stands, and the actions the website offers.
import * as WebBrowser from 'expo-web-browser';
import { api } from './api';

const low = (v: any) => String(v || '').toLowerCase();
export const needsMe = (e: any, email?: string) => e.status === 'sent' && e.signers.some((x: any) => low(x.email) === low(email) && (x.status === 'sent' || x.status === 'viewed'));
export const SIG_FOLDERS: [string, string, (e: any, me?: string) => boolean][] = [
  ['action', 'Needs you', (e, me) => needsMe(e, me)],
  ['waiting', 'Waiting', (e, me) => (e.status === 'sent' || e.status === 'finalizing') && !needsMe(e, me)],
  ['tofile', 'To file', (e) => e.status === 'completed' && !e.docId && !e.noFile],
  ['completed', 'Completed', (e) => e.status === 'completed'],
  ['closed', 'Voided', (e) => e.status === 'voided' || e.status === 'declined'],
  ['all', 'All', () => true],
];
export const lastAt = (e: any) => e.events?.[e.events.length - 1]?.at || e.completedAt || e.createdAt;
export const turnOf = (e: any) => Math.min(...e.signers.filter((x: any) => x.status !== 'signed').map((x: any) => x.order || 1));
export const isMine = (x: any, email?: string) => low(x.email) === low(email);

export function statusOf(e: any, me?: string): { icon: string; tone: 'warn' | 'blue' | 'good' | 'bad' | ''; label: string; sub: string } {
  const signed = e.signers.filter((x: any) => x.status === 'signed').length;
  const of = `${signed} of ${e.signers.length} signed`;
  if (needsMe(e, me)) return { icon: 'sign', tone: 'warn', label: 'Needs your signature', sub: of };
  if (e.status === 'sent') {
    if (signed === e.signers.length) return { icon: 'clock', tone: 'blue', label: 'Signed, finishing up', sub: of };
    const t = turnOf(e);
    const now = e.signers.filter((x: any) => x.status !== 'signed' && (x.order || 1) === t);
    return { icon: 'clock', tone: 'blue', label: 'Waiting for ' + (now.length > 2 ? `${now.length} people` : now.map((x: any) => x.name.split(' ')[0]).join(' & ')), sub: of };
  }
  if (e.status === 'finalizing') return { icon: 'clock', tone: 'blue', label: 'Finishing', sub: of };
  if (e.status === 'completed') return { icon: 'check', tone: 'good', label: 'Completed', sub: e.docId ? 'Filed' : e.noFile ? 'No filing needed' : 'Not filed yet' };
  if (e.status === 'declined') return { icon: 'x', tone: 'bad', label: 'Declined', sub: e.signers.find((x: any) => x.status === 'declined')?.name || '' };
  return { icon: 'x', tone: '', label: 'Voided', sub: e.voidReason || '' };
}

export const esign = (path: string, body: any) => api<any>('/api/esign/' + path, body);
export async function openEnvFile(envId: string, q = '') {
  const { url } = await api<{ url: string }>(`/api/esign/file?envId=${encodeURIComponent(envId)}&json=1${q}`);
  await WebBrowser.openBrowserAsync(url, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET });
}
export async function signLink(envId: string, signerId: string) {
  const d = await esign('link', { envId, signerId });
  return d.url as string;
}
