# Tabbat: App Store Connect details

Release plan: **internal TestFlight only**. Do not submit for App Review while the app uses invented data. Apple's guideline 2.2 rejects demo apps, and there is no public server yet.

## New App form (App Store Connect → Apps → + → New App)

| Field | Value |
|---|---|
| Platform | iOS |
| Name | Tabbat Election Checker (the first choice, "Tabbat: Check Election Messages", is over Apple's 30-character limit) |
| Apple ID | 6843268350 (created 5 December 2026) |
| Primary language | English (U.K.) |
| Bundle ID | com.tenxbrains.tabbat |
| SKU | TABBAT-IOS-01 |
| User access | Full access |

## TestFlight

**What to test** (shown to testers):

> Tabbat is a hackathon prototype with invented notices. It is not an INEC service. The date 20 February 2027 is not the real election date.
> Before testing, start the Tabbat server on a Mac (`npm run dev` in the tabbat folder). Then, in the app, open Settings and enter the Mac's address on the same Wi-Fi, for example http://192.168.1.4:3000.
> Try: paste a signed notice, change one word and check again, check a code like TB-K4Z3, share text from another app to Tabbat, and verify the Registry.

**Beta app description:** Check whether an election message was really signed by the body it names. If it cannot tell, a person reviews it.

**Feedback email:** add the team's address in App Store Connect.

## Export compliance

The app uses only Apple's built-in encryption (HTTPS, SHA-256 and Ed25519 signature checks). `ITSAppUsesNonExemptEncryption` is already `NO` in the app, so App Store Connect won't ask.

## App privacy (needed before any public release)

- **Data collected:** User content (the message text the user chooses to check). It is not linked to identity and not used for tracking. It is used only to run the app.
- **Privacy policy URL:** needed for public release. None exists yet.

## Screenshots

`screenshots/` contains five iPhone 6.9-inch screenshots (1320 × 2868), taken on 5 December 2026 from the iPhone 17 Pro Max simulator against a local demo server.
