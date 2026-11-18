// Twilio webhooks: incoming texts and calls, call steps, voicemail, delivery updates. Only
// Twilio can call these (every request is checked against TWILIO_AUTH_TOKEN). Texts and calls
// to a user's business number go to that user's company; the old shared number goes to the
// company in the path (or the main company).
import { getStore } from '@netlify/blobs';
import { makeDb } from '../lib/db.mjs';
import { handleTwilio } from '../lib/comm-core.mjs';
import { orgFromPath } from '../lib/tenant.mjs';
import { STORE } from '../lib/session.mjs';

export default async (req) => {
  const url = new URL(req.url);
  const { org } = orgFromPath(url.pathname);
  if (!org) return new Response('Not found', { status: 404 });
  const sb = { url: Netlify.env.get('SUPABASE_URL'), key: Netlify.env.get('SUPABASE_SECRET_KEY') };
  try {
    return await handleTwilio(req, { db: makeDb({ ...sb, org }), dbFor: (o) => makeDb({ ...sb, org: o }), store: getStore({ name: STORE, consistency: 'strong' }), token: Netlify.env.get('TWILIO_AUTH_TOKEN'), site: url.origin });
  } catch (e) {
    console.error(e);
    return new Response('Error', { status: 500 });
  }
};

export const config = { path: ['/api/twilio/*', '/o/*/api/twilio/*'] };
