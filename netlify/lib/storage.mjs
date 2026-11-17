// Supabase Storage, server side only. Files live in a private bucket; the browser only
// ever gets short-lived signed links, issued after Groundwork checks the user's access.

export const BUCKET = 'transaction-docs';
export const MAX_BYTES = 50 * 1024 * 1024;
export const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/plain'];

// `org` scopes every path to that company's folder; record data keeps the short path.
export function makeStorage({ url, key, org = 'main', fetchImpl = fetch }) {
  if (!url || !key) return null;
  const P = org === 'main' ? '' : `o/${org}/`;
  const base = url.replace(/\/$/, '') + '/storage/v1';
  const headers = { apikey: key, 'Content-Type': 'application/json' };
  if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key;
  const enc = (p) => (P + p).split('/').map(encodeURIComponent).join('/');
  async function req(path, body) {
    const r = await fetchImpl(base + path, { method: 'POST', headers, body: JSON.stringify(body || {}) });
    const text = await r.text();
    if (!r.ok) throw Object.assign(new Error(`Storage error ${r.status}: ${text.slice(0, 200)}`), { status: r.status });
    return text ? JSON.parse(text) : {};
  }
  return {
    // Browser PUTs the file straight to this URL (valid ~2 hours, single path, no overwrite).
    async uploadUrl(path) {
      const d = await req(`/object/upload/sign/${BUCKET}/${enc(path)}`);
      return base + d.url;
    },
    async downloadUrl(path, fileName, seconds = 300) {
      const d = await req(`/object/sign/${BUCKET}/${enc(path)}`, { expiresIn: seconds });
      const u = new URL(base + d.signedURL);
      if (fileName) u.searchParams.set('download', fileName);
      return u.toString();
    },
    // Server-side read and write, used for e-signing (stamping PDFs).
    async get(path) {
      const h = { ...headers }; delete h['Content-Type'];
      const r = await fetchImpl(`${base}/object/${BUCKET}/${enc(path)}`, { headers: h });
      if (!r.ok) throw Object.assign(new Error(`Storage error ${r.status}`), { status: r.status });
      return new Uint8Array(await r.arrayBuffer());
    },
    async put(path, bytes, contentType) {
      const r = await fetchImpl(`${base}/object/${BUCKET}/${enc(path)}`, { method: 'POST', headers: { ...headers, 'Content-Type': contentType, 'x-upsert': 'false' }, body: bytes });
      if (!r.ok) throw Object.assign(new Error(`Storage error ${r.status}: ${(await r.text()).slice(0, 200)}`), { status: r.status });
      return path;
    },
    async remove(paths) {
      const r = await fetchImpl(`${base}/object/${BUCKET}`, { method: 'DELETE', headers, body: JSON.stringify({ prefixes: paths.map((x) => P + x) }) });
      if (!r.ok) throw Object.assign(new Error(`Storage error ${r.status}: ${(await r.text()).slice(0, 200)}`), { status: r.status });
      return true;
    },
    async exists(path) {
      const i = path.lastIndexOf('/');
      const rows = await req(`/object/list/${BUCKET}`, { prefix: P + path.slice(0, i), search: path.slice(i + 1), limit: 5 });
      return rows.find((r) => r.name === path.slice(i + 1)) || null;
    },
    // Removes every file in this company's folder (company deletion only).
    async purge(limit = 5000) {
      if (!P) throw new Error('Refusing to purge the main company');
      const files = [];
      const walk = async (dir, depth) => {
        if (depth > 6 || files.length >= limit) return;
        for (let off = 0; ; off += 1000) {
          const rows = await req(`/object/list/${BUCKET}`, { prefix: dir.replace(/\/$/, ''), limit: 1000, offset: off });
          for (const r of rows) { if (r.id) files.push(dir + r.name); else await walk(dir + r.name + '/', depth + 1); }
          if (rows.length < 1000) break;
        }
      };
      await walk(P, 0);
      for (let i = 0; i < files.length; i += 500) {
        const r = await fetchImpl(`${base}/object/${BUCKET}`, { method: 'DELETE', headers, body: JSON.stringify({ prefixes: files.slice(i, i + 500) }) });
        if (!r.ok) throw Object.assign(new Error(`Storage error ${r.status}`), { status: r.status });
      }
      return files.length;
    },
  };
}

export const safeName = (n) => String(n || 'document').normalize('NFKD').replace(/[^\w.\- ]+/g, '').replace(/\s+/g, '-').slice(-120) || 'document';
