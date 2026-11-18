import { getStore } from '@netlify/blobs';
import { STORE } from '../lib/session.mjs';
import { makeDb } from '../lib/db.mjs';
import { makeMail, groundworkFrom } from '../lib/mail.mjs';
import { makeStripe } from '../lib/billing.mjs';
import { handleBilling } from '../lib/billing-route.mjs';
import { hashPassword } from '../lib/auth-core.mjs';

export default async (req) => {
  const sb = { url: Netlify.env.get('SUPABASE_URL'), key: Netlify.env.get('SUPABASE_SECRET_KEY') };
  return handleBilling(req, {
    store: getStore({ name: STORE, consistency: 'strong' }),
    secret: Netlify.env.get('GW_SESSION_SECRET'),
    stripe: makeStripe(Netlify.env.get('STRIPE_SECRET_KEY')),
    webhookSecret: Netlify.env.get('STRIPE_WEBHOOK_SECRET'),
    mail: makeMail({ key: Netlify.env.get('RESEND_API_KEY'), from: groundworkFrom(Netlify.env.get('ESIGN_FROM')) }),
    dbFor: (org) => makeDb({ ...sb, org }),
    hashPassword,
  });
};

export const config = { path: '/api/billing/*' };
