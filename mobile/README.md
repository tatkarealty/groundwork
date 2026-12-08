# Groundwork for iPhone

A native iPhone app built with [Capacitor](https://capacitorjs.com). It opens
https://groundhq.app inside the app, so whatever ships to `main` (and Netlify)
shows up in the app right away with no App Store update. You only need a new
app build when something in this folder changes.

What the app adds on top of the website:

- Its own icon, dark launch screen, and a status bar that matches the top bar.
- Opens straight to sign-in (no marketing home page) and stays signed in.
- Phone and text links open the Phone and Messages apps.
- File pickers offer **Take Photo** and the photo library, for transaction documents.
- A "Can't reach Groundwork" screen with **Try again** when there's no connection.
- No billing screens in the app. Owners add a card on the website.

The website can tell it's running in the app two ways: the request's user agent
contains `GroundworkApp/1` (see `netlify/edge-functions/gate.mjs`), and in the
browser `isNativeApp()` from `src/lib.js` returns true (the page's `<html>` also
gets the class `native-app`).

## One-time setup (on your Mac)

1. Install **Xcode** from the Mac App Store and open it once to finish setup.
2. Install **Node.js 22 or newer** (https://nodejs.org).
3. Join the **Apple Developer Program** ($99/year): https://developer.apple.com/programs/enroll/
4. In Xcode → Settings → Accounts, sign in with that Apple ID.

## Build and run

```
cd mobile
npm install
npx cap sync ios
npx cap open ios
```

Xcode opens the `App` project. Then:

1. Click **App** in the left sidebar → **Signing & Capabilities** → pick your **Team**.
   Leave "Automatically manage signing" on. The bundle ID is `app.groundhq.groundwork`.
2. Plug in your iPhone (or choose a simulator) at the top of the window and press **▶ Run**.
   The first time on a real phone: on the iPhone, go to Settings → General →
   VPN & Device Management and trust your developer certificate.

## Send it to TestFlight

1. In Xcode choose **Any iOS Device (arm64)** as the destination, then **Product → Archive**.
2. When the Organizer window opens, click **Distribute App → App Store Connect → Upload**.
3. In [App Store Connect](https://appstoreconnect.apple.com) the build shows up under
   **TestFlight** after a few minutes. Add yourself and your agents as testers
   (internal testers need no review; up to 100 people).
4. Testers install the **TestFlight** app on their iPhone and accept the invite.

Before each new upload, bump **Build** (and **Version** for a public release) on the
App target's **General** tab.

## Changing the app

- Settings for the shell live in `capacitor.config.json`. After editing it, run `npx cap sync ios`.
- `www/offline.html` is the no-connection screen. `www/index.html` is only a fallback.
- The icon is `ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png` (1024×1024, no transparency)
  and the launch screen image is in `Splash.imageset`.
