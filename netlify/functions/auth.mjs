import { getStore } from '@netlify/blobs';
import { handle } from '../lib/auth-core.mjs';
import { STORE } from '../lib/session.mjs';

export default async (req) =>
  handle(req, {
    store: getStore({ name: STORE, consistency: 'strong' }),
    secret: Netlify.env.get('GW_SESSION_SECRET'),
    ownerSeed: Netlify.env.get('GW_OWNER'),
  });

export const config = { path: '/api/auth/*' };
