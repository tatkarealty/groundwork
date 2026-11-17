// Public email links: open pixel, click redirect, unsubscribe. Every link is signed with
// the sending company's own secret, and carries that company in the path (/o/<company>/api/t/...).
import { handleTrack } from '../lib/mail-core.mjs';
import { mailContext } from '../lib/mail-env.mjs';
import { orgFromPath } from '../lib/tenant.mjs';

export default async (req) => {
  const url = new URL(req.url);
  const { org } = orgFromPath(url.pathname);
  if (!org) return new Response('Not found', { status: 404 });
  const mc = mailContext(url.origin, org);
  if (!mc.db || !mc.secret) return new Response('Not available', { status: 503 });
  try { return await handleTrack(req, mc); } catch (e) { console.error(e); return new Response('Something went wrong', { status: 500 }); }
};
export const config = { path: ['/api/t/*', '/o/*/api/t/*'] };
