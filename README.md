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

## Transactions

SkySlope-style transaction files live under **Transactions** in the top nav.

- **Types:** residential buyer, residential listing, residential lease, commercial sale, commercial lease. Each has its own document checklist and key dates (`src/txdata.js`).
- **Start a file** from a deal ("Start transaction file") or standalone from the Transactions page.
- **Documents** upload straight to the private Supabase Storage bucket `transaction-docs` (50 MB max; PDF, images, Word, Excel, text). The browser gets a short-lived signed upload URL from `/api/docs/upload`, then `/api/docs/commit` confirms the file landed. Downloads go through `/api/docs/file`, which checks access and redirects to a signed URL.
- **Review:** agents upload; the owner approves or sends back with a required note. A sent-back document creates a "Fix document" task for the agent. Every version is kept. The review queue shows business days left on the ADRE 10-business-day broker review window.
- **Key dates** (inspection, financing, close of escrow, etc.) become tasks automatically and stay in sync when changed.
- **Records:** documents and transaction files cannot be deleted from the app. ADRE requires keeping records for 5 years after the transaction ends (A.R.S. § 32-2151.01).
- **Access:** agents see transactions for the sides (residential/commercial) they're allowed on. Document records are written only by the server.
