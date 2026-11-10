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

## E-signatures

Groundwork has its own e-signing, built in (no DocuSign account needed).

- **Signings workspace** (Groundwork logo → Signings): an **Overview** (drop a PDF to start, counts for Action required / Waiting for others / Needs filing / Completed, recent activity), **Manage** (folders + a table with one-click Sign / Remind / File / Download), and a detail page per request (recipients with Sent → Opened → Signed, document, message, full history).
- **Send** (a 4-step wizard): 1 Documents (upload, or pick a PDF from a transaction file; client; where to file the signed copy) → 2 Recipients (needs to sign / receives a copy, optional **signing order**) → 3 Fields (drag fields per recipient; page thumbnails; copy/paste, duplicate, every page; replace document) → 4 Review & send (email subject + message).
- **Signing order:** signers with a later order number are `queued`; they can't open the document to sign and get emailed automatically when everyone before them has signed. Copy recipients get the signed PDF when it's complete.
- **Sign:** each signer gets a private link (`/sign/<token>`, no account needed). They check the electronic-records box on a banner over the document, then a yellow Start/Next tab walks them field to field; they adopt a signature (four styles or drawn) and click Finish. Works on phones.
- **Links:** tokens are HMAC-signed per signer. "Link" in the Signatures panel copies a signer's link again; issuing a new link kills the old one. Voiding kills every link.
- **Finished copy:** when the last person signs, the server stamps every field onto the original PDF, adds an envelope ID footer to each page and appends a **Certificate of Completion** (each signer's email, IP, device, and when they opened, agreed and signed, plus the full event history). It's saved as a new version of the same checklist item and goes into the broker review queue.
- **Tamper evidence:** the SHA-256 of the original and the finished file are stored with the envelope. **Verify signed PDF** on the Transactions page checks any file against them.
- **Email (optional):** set `RESEND_API_KEY` and `ESIGN_FROM` (e.g. `Groundwork <sign@groundhq.app>`, on a domain verified in Resend) and Groundwork emails invitations, reminders and completed copies. Without them, copy each link and send it yourself.
- **Limits:** PDFs only; locked/password-protected PDFs and rotated pages need to be printed to a new PDF first. Signers sign in any order unless signing order is on.
- Code: `netlify/lib/esign-core.mjs` (rules), `netlify/lib/esign-pdf.mjs` (stamping + certificate), `src/sendflow.jsx` (send wizard), `src/signatures.jsx` (Signings workspace), `src/esign.jsx` (shared bits), `src/sign/` (signer page, bundled into `netlify/lib/sign-page.gen.mjs` by `build.mjs`).

## Teams and roles

- **Owner (broker):** sees and manages everything; creates teams and logins under Admin → Users & teams.
- **Team lead:** adds, resets and removes the agents on their team (Admin → My team), sees their team's people, reassigns leads within the team, and reviews their team's transaction documents.
- **Agent:** sees only their own people (assigned to them, or shared with them as a collaborator).
- **Outside brokerage teams:** mark a team "Outside brokerage" and its documents are reviewed by its own team lead; they don't appear in the owner's review queue.
- Teams live in the Blobs store (`teams`); logins carry `role` and `team`. Visibility rules are in `netlify/lib/access.mjs`.

## Email and texting

- **Email** (`/api/comm/email`) goes through Resend. Agents whose address is on a verified domain (`MAIL_DOMAINS`, default: the `ESIGN_FROM` domain) send as themselves; others send as "Name via Groundwork" with replies to their own address. Only a person's own saved addresses can be emailed. Every send is logged on the timeline.
- **Texting** (`/api/comm/text`) goes through Twilio. Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_MESSAGING_SERVICE_SID` (or `TWILIO_FROM_NUMBER`). In Twilio, point the number's incoming-message webhook to `https://groundhq.app/api/twilio/sms` (HTTP POST). Delivery updates come back to `/api/twilio/status`.
- Incoming texts land in the Inbox and on the person's timeline (a text from an unknown number becomes a new lead). Every webhook is checked against Twilio's signature.
- **STOP / START:** opt-outs are stored per phone number (`optouts`, written only by the server) and block sending until the person texts START.
