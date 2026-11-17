// Twilio webhooks: incoming texts and delivery updates. Only Twilio can call these
// (every request is checked against TWILIO_AUTH_TOKEN). Delivery updates for another
// company come back on /o/<company>/api/twilio/status; incoming texts go to the main company.
import { makeDb } from '../lib/db.mjs';
import { handleTwilio } from '../lib/comm-core.mjs';
import { orgFromPath } from '../lib/tenant.mjs';

export default async (req) => {
  const { org } = orgFromPath(new URL(req.url).pathname);
  if (!org) return new Response('Not found', { status: 404 });
  const db = makeDb({ url: Netlify.env.get('SUPABASE_URL'), key: Netlify.env.get('SUPABASE_SECRET_KEY'), org });
  if (!db) return new Response('Unavailable', { status: 503 });
  try {
    return await handleTwilio(req, { db, token: Netlify.env.get('TWILIO_AUTH_TOKEN') });
  } catch (e) {
    console.error(e);
    return new Response('Error', { status: 500 });
  }
};

export const config = { path: ['/api/twilio/*', '/o/*/api/twilio/*'] };
