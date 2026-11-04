# Groundwork

CRM for Tatka Realty — residential now, commercial next. Lives at groundhq.app.

## Run it

```
npm install
npm run build   # writes dist/index.html
```

Open `dist/index.html` in a browser. Netlify runs the same build on every push to `main`.

## Layout

- `src/shell.jsx` — top bar, routing, modals
- `src/people.jsx` — People list, smart lists, bulk actions, call mode
- `src/person.jsx` — person profile (info · timeline · tasks/appts/deals/plans)
- `src/inbox.jsx`, `tasks.jsx` (tasks + calendar), `deals.jsx`, `reports.jsx`, `admin.jsx`, `dashboard.jsx`
- `src/store.js` — all data changes (reducer). Saves to the browser for now; the database swap happens here.
- `src/seed.js` — sample data

## Sign-in

Every page is behind a login (`netlify/edge-functions/gate.mjs`). Sign-in, password changes and agent logins are handled by `netlify/functions/auth.mjs` (logic in `netlify/lib/auth-core.mjs`). Logins live in the `groundwork-auth` Blobs store; passwords are scrypt-hashed.

Netlify env vars: `GW_SESSION_SECRET` (signs session cookies — changing it signs everyone out) and `GW_OWNER` (seeds the first owner login if no logins exist).

## Lead API

`POST /api/v1/leads` (also `/api/v1/events`) with an API key from Admin → API. Keys are stored as SHA-256 hashes in the `groundwork-auth` Blobs store. Logic: `netlify/lib/leads-core.mjs` (auth, CORS, rate limit) and `netlify/lib/intake.mjs` (field mapping, dedupe, Lead Flow via the shared reducer in `src/store.js`).
