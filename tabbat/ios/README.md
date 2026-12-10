# Tabbat for iPhone

A native app for voters. Staff tools stay on the website. It needs iOS 17 and a running Tabbat server.

> **Demo with invented data.** It is not an INEC service.

## Run it

1. In the `tabbat` folder: `npm install`, then `npm run dev`.
2. Open `ios/Tabbat.xcodeproj` in Xcode 16 or newer.
3. Choose an iPhone simulator and press Run.

### On your iPhone

1. In Xcode, open **Settings → Accounts** and sign in with your Apple ID.
2. Unlock the iPhone, connect it by cable or the same Wi-Fi, and turn on **Developer Mode** if asked.
3. For the `Tabbat` and `TabbatShare` targets, under **Signing & Capabilities**, choose your team.
4. Start a server the phone can reach: `npx next dev -H 0.0.0.0 -p 3000`.
5. Run the app. Then, in **Settings**, enter your Mac's address, for example `http://192.168.1.4:3000`. Allow **Local Network** when the phone asks.

If the app identifier or app group is already taken, change both, and change `Settings.group` to match.

`-server <address>` as a launch argument saves the address once, and `-tab 3` opens the Registry (0 Home, 1 Check, 2 Tickets, 3 Registry, 4 Settings).

## What it does

| Screen | Use |
|---|---|
| Start screen | Lime screen with the logo while the app opens |
| Home | Logo, Check and Paste buttons, signed-list status, three steps, a safety tip, and links to every page of the website |
| Check | Paste a message and get the answer, with Read aloud and Share |
| Tickets | Look up messages waiting for fact-checkers |
| Registry | The phone checks every signature itself, with Simulate tampering |
| Settings | Theme, answer language, read aloud, server address, clearing saved data, and the about and privacy text |
| Share to Tabbat | Send text from another app. Nothing is sent to the server until you tap Check |

**Website pages.** Home lists all 11 pages, grouped as in the website's sidebar:
- **For voters:** Home, Check a Message, Basic Phone, Social Feed
- **For teams:** Monitoring, Fact-Checkers, Issuer Console
- **Public record:** Ask Tabbat, Dashboard, Registry, Transparency

Home, Check and Registry open the app's own screens. The others open the server's page in Safari inside the app, with the address shown. Team pages need a staff sign-in, and the public demo closes them.

## How the phone protects the word "Official"

The server's word is not enough. For any answer that cites a signed notice, the phone downloads the signed list and checks every hash, link and signature. For "Official", it also checks that the notice is in force and the wording matches. If anything fails, it shows **Not confirmed**.

It remembers the newest entry it saw from each server. If that entry later disappears or changes, it warns you. `npm run reset` on a demo server also causes this warning.

## Built-in registry key

A build can carry the registry operator's public key. Then the phone accepts only a signed list whose first entry (the "genesis") holds that key and is signed by it. A hacked or fake server cannot make its own list pass. The phone shows **Wrong registry** and no answer is called proven.

From the `tabbat` folder, read the key from your own server, or from a saved copy of its `/api/registry`:

```bash
npx tsx scripts/pin-operator-key.mts https://your-server.example
npx tsx scripts/pin-operator-key.mts --clear     # release builds with no built-in key
```

It checks the whole list first, then writes the release key in `ios/Config/Pinning.xcconfig` and `android/pinning.properties`. Compare the printed key with the one your server shows before you ship. Only a public key goes in the app, never a private one. A new operator key needs a new build. The Registry screen says whether the build has a key.

As committed in this repository:

- **Release builds** are pinned to the hosted demo's key (`rPwE5Z5ofDdQb5GuDKLziFkJQ-S8O_qltb3QssZR8uU`) and open the hosted demo (https://tabbat-production.up.railway.app) by default. Pointed at any other server, they show **Wrong registry**. The TestFlight build 202612091912 (9 December 2026) is built this way.
- **Debug builds** have no key and open `http://localhost:3000`, so they work with any local demo server. They trust the key the server sends.

To run your own registry, re-pin with the script above and rebuild.

## Limits

- A build without a built-in key (any debug build) must trust the list the server gives it the first time. A fake server could give a fake list.
- Fact-checks and "In review" answers come from the server and are not proved on the phone.
- It needs a connection. Nothing works offline.
- Buttons and labels are in English. Only answers are in five languages, and four of those await review.
- No voter has tested it. It has not been tried on a real iPhone or with VoiceOver.

## Tests

The UI tests need a Tabbat server at `localhost:3100`:

```bash
npx next dev -p 3100   # in the tabbat folder
xcodebuild test -project Tabbat.xcodeproj -scheme Tabbat -destination 'platform=iOS Simulator,name=iPhone 17'
```

The 12 logic tests cover the signed list, edits, codes and server addresses. The 6 UI tests cover Check, Settings, Registry, links to all 11 website pages, sharing from Safari, and Apple's accessibility scan.

The scan still reports three things:
- "Look up" is too faint while it is turned off.
- One unnamed element, probably in Apple's tab bar, is too faint.
- Text that has scrolled under the see-through tab bar counts as too faint.
- List headers do not fully follow large text sizes.

Nobody has tried the app with VoiceOver yet.

Text rules come from `src/lib/normalize.ts`. After changing it, run `tools/build-rules.sh`. `Shared/phone-rules.js` is generated: do not edit it.
