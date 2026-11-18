// Once a day: remind owners of no-card free trials before the trial ends.
import { getStore } from '@netlify/blobs';
import { STORE } from '../lib/session.mjs';
import { makeMail, groundworkFrom } from '../lib/mail.mjs';
import { trialReminders } from '../lib/billing.mjs';

export default async () => {
  const n = await trialReminders({ store: getStore({ name: STORE, consistency: 'strong' }), mail: makeMail({ key: Netlify.env.get('RESEND_API_KEY'), from: groundworkFrom(Netlify.env.get('ESIGN_FROM')) }), origin: 'https://groundhq.app' });
  if (n) console.log('trial reminders sent', n);
};
export const config = { schedule: '17 16 * * *' };
