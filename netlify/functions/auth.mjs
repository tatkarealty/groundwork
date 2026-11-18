import { getStore } from '@netlify/blobs';
import { handle } from '../lib/auth-core.mjs';
import { STORE } from '../lib/session.mjs';
import { makeDb } from '../lib/db.mjs';
import { makeStorage } from '../lib/storage.mjs';
import { makeMail, groundworkFrom } from '../lib/mail.mjs';
import { makeStripe, syncSeats } from '../lib/billing.mjs';
import { makeTwilio } from '../lib/phone.mjs';

export default async (req) => {
  const stripe = makeStripe(Netlify.env.get('STRIPE_SECRET_KEY'));
  const store = getStore({ name: STORE, consistency: 'strong' });
  const sb = { url: Netlify.env.get('SUPABASE_URL'), key: Netlify.env.get('SUPABASE_SECRET_KEY') };
  return handle(req, {
    store,
    stripe,
    tw: makeTwilio({ sid: Netlify.env.get('TWILIO_ACCOUNT_SID'), token: Netlify.env.get('TWILIO_AUTH_TOKEN') }),
    onSeats: (org) => syncSeats({ store, stripe, org }),
    secret: Netlify.env.get('GW_SESSION_SECRET'),
    ownerSeed: Netlify.env.get('GW_OWNER'),
    mail: makeMail({ key: Netlify.env.get('RESEND_API_KEY'), from: groundworkFrom(Netlify.env.get('ESIGN_FROM')) }),
    dbFor: (org) => makeDb({ ...sb, org }),
    storageFor: (org) => makeStorage({ ...sb, org }),
  });
};

export const config = { path: '/api/auth/*' };
