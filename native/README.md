# Groundwork for iPhone (native app)

A native iPhone app built with [Expo](https://expo.dev) (React Native). It signs in to
https://groundhq.app with your normal Groundwork login and works on the same data as the
website, using the same shared logic from `../src` (`store.js`, `records.js`, `ctx.js`, `lib.js`).

## What's in it

- **Sign in** with your Groundwork email and password (stays signed in).
- **Tabs:** Inbox · People · Tasks · Calendar · More, with unread and due badges on the iOS tab bar.
- **People:** search, smart lists (Hot, New, Came back, Clients, In escrow…), one-tap call.
- **Person:** Call · Text · Email · Note, change stage, Activity / Up next / Details.
- **Calls** use your Groundwork business line when it's set up (rings your cell, then connects),
  or the iPhone's Phone app. When you come back to Groundwork it asks how the call went, with an optional follow-up.
- **Texts and email** send through Groundwork when your number or mailbox is connected.
  Otherwise they open Messages or Mail ready to send and get logged.
- **Inbox:** conversations as message bubbles with a reply box.
- **Tasks:** check off (with a haptic tap), add, edit; **Calendar:** day-by-day agenda.
- **More:** links to the rest of Groundwork on the website, sign out.

## Try it on your iPhone (no Apple account needed)

1. On the iPhone, install **Expo Go** from the App Store.
2. On your Mac, install **Node.js** (LTS) from https://nodejs.org.
3. In Terminal, from the repository folder:
   ```
   cd native
   npm install
   npx expo start
   ```
4. A QR code appears. Scan it with the iPhone's Camera app (Mac and iPhone on the same Wi-Fi).
   Groundwork opens in Expo Go. Sign in with your Groundwork login.

Changes you save while it's running show up on the phone right away.

`npx expo start` then press **i** opens it in the iPhone Simulator instead (needs Xcode).

## A real App Store / TestFlight build

Needs the Apple Developer Program ($99/year). Expo builds and signs in the cloud:

```
cd native
npx eas-cli@latest login        # free Expo account
npx eas-cli@latest build -p ios # asks for your Apple ID the first time
npx eas-cli@latest submit -p ios
```

The build then appears in App Store Connect → TestFlight. Or build locally with `npx expo run:ios` (Xcode).

## Notes for developers

- Entry is `index.js` → `src/root.tsx`. The data provider (`src/lib/data.tsx`) sits above the router and
  syncs like `src/sync.js` on the website: load `/api/data`, apply changes with the shared reducer, send diffs back,
  poll every 30 seconds and when the app comes to the front.
- Sign-in posts to `/api/auth/login`; iOS keeps the session cookie for later requests (`src/lib/api.ts`).
- Shared JS is imported as `@shared/...` (see `metro.config.js`, `tsconfig.json`, `src/shared.d.ts`).
- `npm run typecheck` checks types. `EXPO_PUBLIC_DEMO=1` shows "Try with sample data" on the sign-in screen.
