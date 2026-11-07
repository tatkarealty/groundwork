// Twilio webhooks: incoming texts and delivery updates. Only Twilio can call these
// (every request is checked against TWILIO_AUTH_TOKEN).
import { makeDb } from '../lib/db.mjs';
import { handleTwilio } from '../lib/comm-core.mjs';

export default async (req) => {
  const db = makeDb({ url: Netlify.env.get('SUPABASE_URL'), key: Netlify.env.get('SUPABASE_SECRET_KEY') });
  if (!db) return new Response('Unavailable', { status: 503 });
  try {
    return await handleTwilio(req, { db, token: Netlify.env.get('TWILIO_AUTH_TOKEN') });
  } catch (e) {
    console.error(e);
    return new Response('Error', { status: 500 });
  }
};

export const config = { path: '/api/twilio/*' };
