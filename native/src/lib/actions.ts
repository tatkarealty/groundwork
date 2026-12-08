// Calling, texting and emailing from the phone, plus "how did that call go?" when you come back.
import { Alert, AppState, Linking } from 'react-native';
import { router } from 'expo-router';
import { primaryPhone, phoneFmt, fullName } from '@shared/lib.js';
import { sendComm, type CommStatus } from './api';

const digits = (p: string) => String(p || '').replace(/[^\d+]/g, '');
let pendingCall: { id: string; at: number } | null = null;

// Opens the Phone app; when you come back to Groundwork it asks how the call went.
export function dial(c: any, number?: string) {
  const to = number || primaryPhone(c);
  if (!to) return;
  pendingCall = { id: c.id, at: Date.now() };
  Linking.openURL('tel:' + digits(to)).catch(() => { pendingCall = null; });
}

export function watchCallReturns() {
  let wentAway = false;
  const sub = AppState.addEventListener('change', (st) => {
    if (st !== 'active') { if (pendingCall) wentAway = true; return; }
    if (pendingCall && wentAway && Date.now() - pendingCall.at < 3 * 3600e3) { const id = pendingCall.id; pendingCall = null; wentAway = false; setTimeout(() => router.push({ pathname: '/log-call', params: { id } }), 400); }
  });
  return () => sub.remove();
}

// Call button on a person: Groundwork's business line (rings your cell, then connects) when set up.
export function callPerson(c: any, comm: CommStatus, onActivity: (a: any) => void, toast: (m: string) => void) {
  const to = primaryPhone(c);
  if (!to) return;
  if (!(comm?.voice && comm.phone?.number && comm.phone?.cell)) { dial(c, to); return; }
  Alert.alert('Call ' + (c.first || fullName(c)), phoneFmt(to), [
    { text: 'From my Groundwork number', onPress: async () => { try { onActivity(await sendComm('call', { contactId: c.id, to })); toast('Answer your cell. We’ll connect you.'); } catch (e: any) { toast(e.message); } } },
    { text: 'From this iPhone', onPress: () => dial(c, to) },
    { text: 'Cancel', style: 'cancel' },
  ]);
}

export const smsUrl = (to: string, body: string) => 'sms:' + digits(to) + '&body=' + encodeURIComponent(body);
export const mailUrl = (to: string, subject: string, body: string) => 'mailto:' + to + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
