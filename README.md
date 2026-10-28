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
