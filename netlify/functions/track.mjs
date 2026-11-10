// Public email links: open pixel, click redirect, unsubscribe. Every link is signed.
import { handleTrack } from '../lib/mail-core.mjs';
import { mailContext } from '../lib/mail-env.mjs';

export default async (req) => {
  const mc = mailContext(new URL(req.url).origin);
  if (!mc.db || !mc.secret) return new Response('Not available', { status: 503 });
  try { return await handleTrack(req, mc); } catch (e) { console.error(e); return new Response('Something went wrong', { status: 500 }); }
};
export const config = { path: '/api/t/*' };
